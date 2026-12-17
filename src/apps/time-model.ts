export type Tone = 'soft' | 'chime' | 'signal';

export interface TimerEntry {
  id: string;
  label: string;
  durationMs: number;
  remainingMs: number;
  endsAt: number | null;
  paused?: boolean;
  tone: Tone;
}

export interface TimerPreset {
  id: string;
  label: string;
  durationMs: number;
  tone: Tone;
}

export interface TimerData {
  timers: TimerEntry[];
  presets: TimerPreset[];
}

export interface StopwatchData {
  elapsedMs: number;
  startedAt: number | null;
  laps: number[];
}

export const TIMERS_KEY = 'timers';
export const STOPWATCH_KEY = 'stopwatch';
export const MAX_TIMERS = 24;
export const MAX_PRESETS = 24;
export const MAX_LAPS = 200;
export const MAX_DURATION = 359_999_000;
export const MIN_DIAL = 15_000;
export const DEFAULT_DIAL = 3_600_000;
export const TONES: Record<Tone, string> = {
  soft: 'ソフト',
  chime: 'チャイム',
  signal: 'シグナル',
};

export function createTimer(id: string, label: string, durationMs: number, tone: Tone = 'soft'): TimerEntry {
  return { id, label, durationMs, remainingMs: durationMs, endsAt: null, tone };
}

export const INITIAL_TIMERS: TimerData = {
  timers: [createTimer('initial', 'タイマー', 25 * 60_000)],
  presets: [],
};

export const INITIAL_STOPWATCH: StopwatchData = { elapsedMs: 0, startedAt: null, laps: [] };

export const fixedPresets: readonly TimerPreset[] = [5, 15, 25].map((minutes) => ({
  id: 'fixed-' + minutes, label: minutes + '分', durationMs: minutes * 60_000, tone: 'soft',
}));

export function nextTimeId() {
  return globalThis.crypto.randomUUID?.() ??
    Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function timerRemaining(timer: TimerEntry, now: number) {
  return timer.endsAt === null ? timer.remainingMs : Math.min(timer.remainingMs, Math.max(0, timer.endsAt - now));
}

export function timerPhase(timer: TimerEntry, now: number): 'running' | 'paused' | 'ready' | 'finished' {
  const remaining = timerRemaining(timer, now);
  if (remaining <= 0 && timer.durationMs > 0) return 'finished';
  if (timer.endsAt !== null) return 'running';
  if (timer.paused || remaining !== timer.durationMs) return 'paused';
  return 'ready';
}

export function resumeTimer(timer: TimerEntry, now: number): TimerEntry {
  if (timer.endsAt !== null && timer.endsAt > now) return timer;
  const remainingMs = timerRemaining(timer, now) || timer.durationMs;
  return remainingMs > 0 ? { ...timer, remainingMs, endsAt: now + remainingMs, paused: false } : timer;
}

export function pauseTimer(timer: TimerEntry, now: number): TimerEntry {
  const remainingMs = timerRemaining(timer, now);
  return { ...timer, remainingMs, endsAt: null, paused: remainingMs > 0 };
}

export function resetTimer(timer: TimerEntry, durationMs = timer.durationMs): TimerEntry {
  return { ...timer, durationMs, remainingMs: durationMs, endsAt: null, paused: false };
}

export function completedTimers(data: TimerData, now: number): TimerEntry[] {
  return data.timers.filter((timer) => timer.endsAt !== null && timer.endsAt <= now);
}

export function settleTimers(data: TimerData, now: number): TimerData {
  const completed = completedTimers(data, now);
  if (!completed.length) return data;
  return {
    ...data,
    timers: data.timers.map((timer) => completed.includes(timer) ? pauseTimer(timer, now) : timer),
  };
}

export function monotonicNow(): number {
  return performance.timeOrigin + performance.now();
}

export function stopwatchElapsed(watch: StopwatchData, now: number): number {
  return watch.elapsedMs + (watch.startedAt === null ? 0 : Math.max(0, now - watch.startedAt));
}

export function durationParts(milliseconds: number) {
  const total = Math.floor(Math.max(0, milliseconds) / 1000);
  return { hours: Math.floor(total / 3600), minutes: Math.floor(total / 60) % 60, seconds: total % 60 };
}

const pad = (number: number) => String(number).padStart(2, '0');

export function timerReadout(milliseconds: number) {
  const parts = durationParts(Math.ceil(Math.max(0, milliseconds) / 1000) * 1000);
  return (parts.hours ? pad(parts.hours) + ':' : '') + pad(parts.minutes) + ':' + pad(parts.seconds);
}

export function stopwatchReadout(milliseconds: number) {
  const { hours, minutes, seconds } = durationParts(milliseconds);
  const hundredths = Math.floor(Math.max(0, milliseconds) / 10) % 100;
  return {
    main: (hours ? pad(hours) + ':' : '') + pad(minutes) + ':' + pad(seconds),
    hundredths: pad(hundredths),
  };
}

export function durationLabel(milliseconds: number) {
  const { hours, minutes, seconds } = durationParts(milliseconds);
  const detailed = [hours ? hours + '時間' : '', minutes ? minutes + '分' : '', seconds ? seconds + '秒' : ''];
  return detailed.join('') || '0秒';
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function numberBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function timerFields(value: unknown): value is TimerPreset {
  return object(value) &&
    typeof value.id === 'string' && /^[a-z0-9-]{1,80}$/i.test(value.id) &&
    typeof value.label === 'string' && value.label.length <= 64 &&
    Number.isInteger(value.durationMs) && numberBetween(value.durationMs, 0, MAX_DURATION) &&
    typeof value.tone === 'string' && Object.hasOwn(TONES, value.tone);
}

function uniqueIds(entries: TimerPreset[]): boolean {
  return new Set(entries.map(({ id }) => id)).size === entries.length;
}

export function validTimerData(value: unknown): value is TimerData {
  if (!object(value) || !Array.isArray(value.timers) || !Array.isArray(value.presets) ||
      value.timers.length > MAX_TIMERS || value.presets.length > MAX_PRESETS) return false;
  return value.timers.every((timer: unknown) => object(timer) && timerFields(timer) &&
      'remainingMs' in timer && numberBetween(timer.remainingMs, 0, timer.durationMs) &&
      'endsAt' in timer && (timer.endsAt === null || numberBetween(timer.endsAt, 0, Number.MAX_SAFE_INTEGER)) &&
      (!('paused' in timer) || typeof timer.paused === 'boolean')) &&
    value.presets.every((preset: unknown) => timerFields(preset) && preset.durationMs > 0) &&
    uniqueIds(value.timers) && uniqueIds(value.presets);
}

export function validStopwatchData(value: unknown): value is StopwatchData {
  if (!object(value) || !numberBetween(value.elapsedMs, 0, Number.MAX_SAFE_INTEGER) ||
      (value.startedAt !== null && !numberBetween(value.startedAt, 0, Number.MAX_SAFE_INTEGER)) ||
      !Array.isArray(value.laps) || value.laps.length > MAX_LAPS) return false;
  return value.laps.every((lap: unknown, index: number, laps: unknown[]) =>
    numberBetween(lap, 0, Number.MAX_SAFE_INTEGER) &&
    (index === 0 || lap >= (laps[index - 1] as number)) &&
    (value.startedAt !== null || lap <= (value.elapsedMs as number)));
}
