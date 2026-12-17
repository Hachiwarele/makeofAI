import { ArrowRight, AudioLines, Clock3 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { notify, playSound, primeAudio, readStored, updateStored, useStored } from '../state';
import {
  INITIAL_STOPWATCH, INITIAL_TIMERS, MAX_DURATION, MAX_TIMERS, STOPWATCH_KEY, TIMERS_KEY,
  completedTimers, createTimer, monotonicNow, nextTimeId, resumeTimer, settleTimers,
  stopwatchElapsed, stopwatchReadout, timerReadout, timerRemaining, type TimerEntry,
} from './time-model';
import './time-status.css';

export function useTimeSample(active: boolean, read: () => number, interval = 0) {
  const [sample, setSample] = useState(read);
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let timeout: ReturnType<typeof setInterval> | undefined;
    const tick = () => setSample(read());
    const stop = () => {
      cancelAnimationFrame(frame);
      clearInterval(timeout);
    };
    const loop = () => {
      tick();
      frame = requestAnimationFrame(loop);
    };
    const sync = () => {
      stop();
      if (document.hidden) return;
      tick();
      if (interval) timeout = setInterval(tick, interval);
      else frame = requestAnimationFrame(loop);
    };
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pageshow', sync);
    sync();
    return () => {
      stop();
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pageshow', sync);
    };
  }, [active, interval, read]);
  return active ? sample : read();
}

type TimeApp = 'timer' | 'stopwatch';
type OpenTimeApp = { onOpen: (app: TimeApp) => void };

const LABEL_MAX = 64;
let preferredTimerId: string | null = null;
export function preferTimer(id?: string) {
  if (id !== undefined) preferredTimerId = id;
  return preferredTimerId;
}

export function addExternalTimer(label: string, durationMs: number, startNow = false) {
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    notify('タイマーには正の時間を指定してください');
    return null;
  }
  const id = nextTimeId();
  const duration = Math.min(MAX_DURATION, Math.max(1000, Math.ceil(durationMs / 1000) * 1000));
  const entry = createTimer(id, label.trim().slice(0, LABEL_MAX) || 'タイマー', duration);
  updateStored(TIMERS_KEY, INITIAL_TIMERS, (old) => {
    if (old.timers.length >= MAX_TIMERS) {
      notify('タイマーは24件まで登録できます');
      return old;
    }
    return { ...old, timers: [...old.timers, startNow ? resumeTimer(entry, Date.now()) : entry] };
  });
  if (!readStored(TIMERS_KEY, INITIAL_TIMERS).timers.some((timer) => timer.id === id)) return null;
  preferredTimerId = id;
  notify(startNow ? entry.label + 'を開始しました' : entry.label + 'を設定しました');
  return id;
}

export function TimerWatchdog() {
  const [data, setData] = useStored(TIMERS_KEY, INITIAL_TIMERS);
  useEffect(() => {
    const request = (event: Event) => {
      const detail = (event as CustomEvent<{ label: string; durationMs: number; startNow?: boolean }>).detail;
      if (typeof detail?.label === 'string') addExternalTimer(detail.label, detail.durationMs, detail.startNow);
    };
    document.addEventListener('mono:request-timer', request);
    return () => document.removeEventListener('mono:request-timer', request);
  }, []);
  useEffect(() => {
    const running = data.timers.filter((timer) => timer.endsAt !== null);
    if (!running.length) return;
    const next = Math.min(...running.map((timer) => timer.endsAt as number));
    let mounted = true;
    let timeout: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(timeout);
      timeout = setTimeout(check, Math.min(30_000, Math.max(0, next - Date.now()) + 4));
    };
    const check = () => {
      const settle = () => {
        if (!mounted) return;
        const now = Date.now();
        let completed: TimerEntry[] = [];
        setData((latest) => {
          completed = completedTimers(latest, now);
          return completed.length ? settleTimers(latest, now) : latest;
        });
        if (!completed.length) { schedule(); return; }
        playSound('done', completed[0].tone);
        notify(completed.length === 1 ?
          (completed[0].label || 'タイマー') + 'が終了しました' : completed.length + '件のタイマーが終了しました');
      };
      if (navigator.locks) void navigator.locks.request('mono:timer-completion', settle).catch(settle);
      else settle();
    };
    schedule();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    return () => {
      mounted = false;
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
    };
  }, [data, setData]);
  return null;
}

export function TimeStatus({ onOpen }: OpenTimeApp) {
  const [data] = useStored(TIMERS_KEY, INITIAL_TIMERS);
  const [watch] = useStored(STOPWATCH_KEY, INITIAL_STOPWATCH);
  const timers = data.timers.filter((timer) => timer.endsAt !== null)
    .sort((a, b) => (a.endsAt as number) - (b.endsAt as number));
  const runningTimer = timers[0];
  const watchRunning = watch.startedAt !== null;
  const now = useTimeSample(Boolean(runningTimer), Date.now, 250);
  const stopwatchNow = useTimeSample(watchRunning, monotonicNow, 250);
  if (!runningTimer && !watchRunning) return null;
  const elapsed = stopwatchReadout(stopwatchElapsed(watch, stopwatchNow));
  return <div className="mono-time-status" aria-label="実行中">
    {runningTimer && <button className="mono-status-chip" type="button" onClick={() => { preferTimer(runningTimer.id); onOpen('timer'); }} aria-label="実行中のタイマー">
      <Clock3 size={15} aria-hidden="true" />
      <span>{timerReadout(timerRemaining(runningTimer, now))}</span>
      {timers.length > 1 && <small>+{timers.length - 1}</small>}
    </button>}
    {watchRunning && <button className="mono-status-chip" type="button" onClick={() => onOpen('stopwatch')} aria-label="実行中のストップウォッチ">
      <AudioLines size={17} aria-hidden="true" />
      <span>{elapsed.main}</span>
    </button>}
  </div>;
}

export function TimerWidget({ onOpen }: OpenTimeApp) {
  const [data] = useStored(TIMERS_KEY, INITIAL_TIMERS);
  const running = data.timers.filter((timer) => timer.endsAt !== null)
    .sort((a, b) => (a.endsAt as number) - (b.endsAt as number));
  const timer = running[0];
  const now = useTimeSample(Boolean(timer), Date.now, 250);
  const launch = () => {
    if (timer) {
      preferredTimerId = timer.id;
      onOpen('timer');
      return;
    }
    primeAudio();
    const id = addExternalTimer('25分タイマー', 25 * 60_000, true);
    if (id) onOpen('timer');
  };
  return <div className="mono-timer-widget">
    <span className="mono-timer-widget-label">
      {timer ? <><Clock3 size={15} aria-hidden="true" />{timer.label || 'タイマー'}</> : 'クイックスタート'}
    </span>
    <strong>{timer ? timerReadout(timerRemaining(timer, now)) : '25:00'}</strong>
    <button type="button" className="mono-timer-widget-button" onClick={launch}>
      {timer ? `確認する${running.length > 1 ? '・ほか' + (running.length - 1) + '件' : ''}` : '25分を開始'}
      <ArrowRight size={15} aria-hidden="true" />
    </button>
  </div>;
}
