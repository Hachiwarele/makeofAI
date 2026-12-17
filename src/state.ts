import { useMemo, useSyncExternalStore } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { defaultPreferences, isPreferences } from './config';
import { STOPWATCH_KEY, TIMERS_KEY, validStopwatchData, validTimerData } from './apps/time-model';

export const MAX_BACKUP_BYTES = 4 * 1024 * 1024;
const backupKey = 'mono-workspace:v1:' + new URL(import.meta.env.BASE_URL, location.href).pathname
  .replace(/\/index\.html$/, '/');
const prefsKey = 'preferences';
type Data = Record<string, unknown>;
export interface Snapshot {
  format: 'mono-workspace';
  version: 1;
  revision: number;
  data: Data;
}
type Status = 'local' | 'recovering' | 'indexed' | 'memory' | 'damaged';
const fresh = (): Snapshot => ({ format: 'mono-workspace', version: 1, revision: 0, data: {} });
const listeners = new Set<() => void>();
const stateCallback = () => state;
const statusCallback = () => status;
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

let status: Status = 'recovering';
let state = fresh();
let rawLocal: string | null = null;
let database: IDBDatabase | null = null;
let started = false;
let channel: BroadcastChannel | undefined;
let damagedLocal: string | null = null;

export function parseSnapshot(input: unknown): Snapshot | null {
  if (!input || typeof input !== 'object') return null;
  const record = input as Partial<Snapshot>;
  if (record.format !== 'mono-workspace' || record.version !== 1 ||
    !Number.isSafeInteger(record.revision) || (record.revision ?? -1) < 0 ||
    !record.data || typeof record.data !== 'object' || Array.isArray(record.data)) return null;
  const data: Data = Object.create(null);
  for (const [key, value] of Object.entries(record.data)) {
    if (!/^[a-z][a-z0-9.-]{0,48}$/.test(key) || key === 'constructor' || key === 'prototype') return null;
    data[key] = value;
  }
  if (Object.hasOwn(data, prefsKey) && !isPreferences(data[prefsKey])) return null;
  if (Object.hasOwn(data, TIMERS_KEY) && !validTimerData(data[TIMERS_KEY])) return null;
  if (Object.hasOwn(data, STOPWATCH_KEY) && !validStopwatchData(data[STOPWATCH_KEY])) return null;
  return { format: 'mono-workspace', version: 1, revision: record.revision!, data };
}

function decode(raw: string): Snapshot | null {
  try { return parseSnapshot(JSON.parse(raw)); } catch { return null; }
}

function readLocal() {
  try {
    const raw = localStorage.getItem(backupKey);
    if (raw === rawLocal) return;
    rawLocal = raw;
    if (raw === null) return;
    const next = decode(raw);
    if (next) {
      damagedLocal = null;
      status = 'local';
      if (next.revision >= state.revision) state = next;
    } else {
      status = 'damaged';
      damagedLocal = raw;
    }
  } catch {
    if (status !== 'indexed') status = 'memory';
  }
}

readLocal();

function setLocal(snapshot: Snapshot) {
  try {
    const data = JSON.stringify(snapshot);
    if (new Blob([data]).size > MAX_BACKUP_BYTES) return false;
    localStorage.setItem(backupKey, data);
    rawLocal = data;
    damagedLocal = null;
    return true;
  } catch { return false; }
}

function mirror(snapshot: Snapshot) {
  if (!database) return;
  try {
    const transaction = database.transaction('workspaces', 'readwrite');
    const records = transaction.objectStore('workspaces');
    const check = records.get(backupKey);
    check.onsuccess = () => {
      const current = parseSnapshot(check.result);
      if (!current || current.revision <= snapshot.revision) records.put(snapshot, backupKey);
    };
    transaction.oncomplete = () => {
      if (status === 'memory' || status === 'recovering' || status === 'damaged') {
        status = 'indexed';
        emit();
      }
    };
  } catch { /* primary browser storage is still available when the mirror fails */ }
}

function adopt(next: Snapshot) {
  if (next.revision <= state.revision) return;
  state = next;
  if (setLocal(next)) status = 'local';
  else if (status !== 'indexed') status = 'memory';
  emit();
}

export function startPersistence() {
  if (started) return;
  started = true;
  addEventListener('storage', (event) => {
    if (event.key !== backupKey) return;
    readLocal();
    emit();
  });
  try {
    channel = new BroadcastChannel(backupKey);
    channel.onmessage = (event) => {
      const next = parseSnapshot(event.data);
      if (next) adopt(next);
    };
  } catch { /* storage events still synchronize windows */ }

  try {
    const request = indexedDB.open('mono-workspace', 1);
    request.onupgradeneeded = () => { request.result.createObjectStore('workspaces'); };
    request.onsuccess = () => {
      database = request.result;
      database.onversionchange = () => {
        database?.close();
        database = null;
      };
      const existing = database.transaction('workspaces', 'readonly').objectStore('workspaces').get(backupKey);
      existing.onsuccess = () => {
        const next = parseSnapshot(existing.result);
        if (next && next.revision > state.revision) adopt(next);
        if (state.revision > 0) mirror(state);
        if (status === 'recovering') {
          status = 'local';
          emit();
        }
      };
      existing.onerror = () => {
        if (status === 'recovering') { status = 'memory'; emit(); }
      };
    };
    request.onerror = request.onblocked = () => {
      if (status === 'recovering') {
        status = 'memory';
        emit();
      }
    };
  } catch {
    if (status === 'recovering') { status = 'memory'; emit(); }
  }
}

function commit(data: Data) {
  const revision = Math.max(Date.now(), state.revision + 1);
  const next: Snapshot = { format: 'mono-workspace', version: 1, revision, data };
  if (new Blob([JSON.stringify(next)]).size > MAX_BACKUP_BYTES) {
    notify('保存できる容量を超えています。不要なデータを整理してからお試しください。');
    return false;
  }
  state = next;
  status = setLocal(next) ? 'local' : 'memory';
  mirror(next);
  channel?.postMessage(next);
  emit();
  return true;
}

export function readStored<T>(key: string, initial: T): T {
  return Object.hasOwn(state.data, key) ? state.data[key] as T : initial;
}

export function updateStored<T>(key: string, initial: T, update: SetStateAction<T>) {
  readLocal();
  if (damagedLocal && state.revision === 0) {
    notify('保存データを読み込めませんでした。「設定」から復元できます。');
    return;
  }
  const previous = readStored(key, initial);
  const next = typeof update === 'function' ? (update as (value: T) => T)(previous) : update;
  if (!Object.is(previous, next)) commit({ ...state.data, [key]: next });
}

export function useStored<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const snapshot = useSyncExternalStore(subscribe, stateCallback, stateCallback);
  const set = useMemo<Dispatch<SetStateAction<T>>>(() => (update) => updateStored(key, initial, update), [key, initial]);
  const value = Object.hasOwn(snapshot.data, key) ? snapshot.data[key] as T : initial;
  return [value, set];
}

export function useStorageStatus() {
  return useSyncExternalStore(subscribe, statusCallback, statusCallback);
}
export function exportWorkspace() {
  return JSON.stringify(state);
}
export function damagedWorkspace() {
  return damagedLocal;
}
export function restoreWorkspace(next: Snapshot) {
  readLocal();
  return commit(next.data);
}

let toast = '';
const toastListeners = new Set<() => void>();
const toastSnapshot = () => toast;
const toastSubscribe = (listener: () => void) => {
  toastListeners.add(listener);
  return () => { toastListeners.delete(listener); };
};
let toastTime: ReturnType<typeof setTimeout>;
export function notify(message: string) {
  toast = message;
  clearTimeout(toastTime);
  if (message) toastTime = setTimeout(() => notify(''), 4400);
  toastListeners.forEach((listener) => listener());
}
export function useNotification() {
  return useSyncExternalStore(toastSubscribe, toastSnapshot, toastSnapshot);
}

let audio: AudioContext | undefined;
export function primeAudio() {
  const { sound } = readStored(prefsKey, defaultPreferences);
  if (!sound) return;
  try {
    const factory = globalThis.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!factory) return;
    if (!audio) audio = new factory();
    if (audio.state === 'suspended') void audio.resume().catch(() => undefined);
  } catch { /* hardware sound is optional */ }
}
export type SoundKind = 'tick' | 'done' | 'draw';
export type SoundTone = 'soft' | 'chime' | 'signal';
export function playSound(kind: SoundKind = 'tick', tone: SoundTone = 'chime') {
  const { sound, volume } = readStored(prefsKey, defaultPreferences);
  if (!audio || audio.state !== 'running' || !sound || volume < 0.01) return;
  const shapes = {
    tick: [440], draw: [330, 495, 660],
    done: tone === 'soft' ? [392, 523] : tone === 'signal' ? [740, 740, 554] : [523, 659, 784],
  };
  const duration = kind === 'tick' ? .045 : .22;
  const lag = kind === 'tick' ? .018 : .115;
  for (const [index, frequency] of shapes[kind].entries()) {
    const start = audio.currentTime + index * lag;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume * (kind === 'tick' ? .022 : .095), start + .009);
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const previous = document.activeElement as HTMLElement | null;
    const area = document.createElement('textarea');
    area.className = 'copy-buffer';
    area.setAttribute('readonly', '');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    try { return document.execCommand('copy'); } catch { return false; } finally {
      area.remove();
      previous?.focus({ preventScroll: true });
    }
  }
}

export function downloadFile(name: string, content: string, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function requestTimer(label: string, durationMs: number, startNow = false) {
  document.dispatchEvent(new CustomEvent('mono:request-timer', { detail: { label, durationMs, startNow } }));
}

export function saveToolNote(title: string, text: string) {
  return import('./apps/notebookState').then(({ addNoteFromTool }) => {
    const id = addNoteFromTool(title, text);
    if (id) notify('メモに保存しました。');
    return id;
  }).catch(() => {
    notify('メモを保存できませんでした。');
    return null;
  });
}
