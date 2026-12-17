import { AudioLines, Bell, Check, CirclePlus, Clock3, Pause, Play, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { defaultPreferences } from '../config';
import { notify, playSound, primeAudio, readStored, useStored } from '../state';
import { DialPlate } from './time-graphics';
import { addExternalTimer, preferTimer, useTimeSample } from './time-services';
import {
  DEFAULT_DIAL, INITIAL_TIMERS, MAX_DURATION, MAX_PRESETS, MIN_DIAL, TIMERS_KEY, TONES,
  durationLabel, durationParts, fixedPresets, nextTimeId, pauseTimer, resetTimer, resumeTimer,
  timerPhase, timerReadout, timerRemaining, type TimerEntry, type TimerPreset, type Tone,
} from './time-model';
import './time.css';

export { addExternalTimer, TimeStatus, TimerWatchdog, TimerWidget } from './time-services';

const dateClock = new Intl.DateTimeFormat('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const calendarClock = new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric' });

function endTime(endsAt: number, now: number) {
  const onDifferentDay = new Date(endsAt).toDateString() !== new Date(now).toDateString();
  return (onDifferentDay ? calendarClock.format(endsAt) + ' ' : '') + dateClock.format(endsAt);
}
const phaseText = { running: '計測中', ready: '設定済み', paused: '一時停止', finished: '完了' } as const;
const LABEL_MAX = 64;

interface DialInputProps {
  timer: TimerEntry;
  updateDuration: (durationMs: number) => void;
}

const ratioAt = (event: PointerEvent<HTMLDivElement>) => {
  const box = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width - 0.5;
  const y = (event.clientY - box.top) / box.height - 0.5;
  const turns = Math.atan2(x, -y) / (2 * Math.PI);
  return { turns: (turns + 1) % 1, radius: Math.hypot(x, y) };
};
const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));

function TimerDial({ timer, updateDuration }: DialInputProps) {
  const now = useTimeSample(timer.endsAt !== null, Date.now);
  const [draft, setDraft] = useState<number | null>(null);
  const drag = useRef<{ id: number; angle: number; raw: number; scale: number } | null>(null);
  const phase = timerPhase(timer, now);
  const editable = phase === 'ready' || phase === 'finished';
  const remaining = editable && draft !== null ? draft : timerRemaining(timer, now);
  const scale = Math.min(MAX_DURATION, Math.max(DEFAULT_DIAL, Math.ceil(timer.durationMs / DEFAULT_DIAL) * DEFAULT_DIAL));
  const ratio = remaining / (drag.current?.scale ?? scale);
  const labels = Array.from({ length: 12 }, (_, index) =>
    String(Math.round(scale / 60_000 * index / 12)).padStart(2, '0'));
  const updateDraft = (value: number, max: number) => setDraft(clamp(Math.round(value / MIN_DIAL) * MIN_DIAL, max));

  const begin = (event: PointerEvent<HTMLDivElement>) => {
    if (!editable || drag.current || event.button !== 0) return;
    const pointer = ratioAt(event);
    if (pointer.radius < 0.29) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    if (event.pointerType !== 'touch') event.currentTarget.focus({ preventScroll: true });
    primeAudio();
    const old = timer.durationMs / scale;
    const distance = Math.abs(pointer.turns - old);
    const raw = Math.min(distance, 1 - distance) < 0.055 ? timer.durationMs : pointer.turns * scale;
    drag.current = { id: event.pointerId, angle: pointer.turns, raw, scale };
    updateDraft(raw, scale);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    const { turns } = ratioAt(event);
    let delta = turns - current.angle;
    if (delta > 0.5) delta -= 1;
    if (delta < -0.5) delta += 1;
    const previous = current.raw;
    current.angle = turns;
    current.raw = clamp(current.raw + delta * current.scale, current.scale);
    if (Math.floor(previous / 300_000) !== Math.floor(current.raw / 300_000)) playSound('tick');
    updateDraft(current.raw, current.scale);
  };
  const release = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    drag.current = null;
    setDraft(null);
    if (event.type === 'pointerup') updateDuration(clamp(Math.round(current.raw / MIN_DIAL) * MIN_DIAL, current.scale));
  };
  const keyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!editable) return;
    const steps: Record<string, number> = {
      ArrowRight: MIN_DIAL, ArrowUp: MIN_DIAL, ArrowLeft: -MIN_DIAL, ArrowDown: -MIN_DIAL,
      PageUp: 300_000, PageDown: -300_000, Home: -MAX_DURATION, End: MAX_DURATION,
    };
    if (!Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    updateDuration(clamp(timer.durationMs + steps[event.key], scale));
  };

  return <div className={`time-dial-input${editable ? ' time-dial-input-editable' : ''}`}
      role={editable ? 'slider' : undefined} tabIndex={editable ? 0 : undefined}
      aria-label={editable ? '時間設定ダイヤル' : undefined}
      aria-valuemin={editable ? 0 : undefined} aria-valuemax={editable ? Math.round(scale / 1000) : undefined}
      aria-valuenow={editable ? Math.round((draft ?? timer.durationMs) / 1000) : undefined}
      aria-valuetext={editable ? durationLabel(draft ?? timer.durationMs) : undefined}
      onPointerDown={begin} onPointerMove={move} onPointerUp={release} onPointerCancel={release}
      onLostPointerCapture={release} onKeyDown={keyboard}>
    <DialPlate kind="timer" labels={labels} progress={ratio} editable={editable}>
      <div className="time-face">
        <span className={`time-face-mode${phase === 'running' ? ' is-live' : ''}`}><i />{phaseText[phase]}</span>
        <span className={`time-readout${remaining >= 3_600_000 ? ' time-readout-wide' : ''}`}>
          {timerReadout(remaining)}
        </span>
        <span className="time-face-caption">
          {phase === 'running' && timer.endsAt !== null ? `終了 ${endTime(timer.endsAt, now)}` :
            phase === 'finished' ? '設定 ' + timerReadout(timer.durationMs) : '残り時間'}
        </span>
      </div>
    </DialPlate>
    {editable && <svg className="time-dial-touch" viewBox="0 0 360 360" aria-hidden="true" focusable="false">
      <circle cx="180" cy="180" r="151" strokeWidth="62" />
    </svg>}
  </div>;
}

function TimerNumberInputs({ timer, disabled, change }: {
  timer: TimerEntry; disabled: boolean; change: (durationMs: number) => void;
}) {
  const fields = durationParts(timer.durationMs);
  return <div className="time-number-fields" role="group" aria-label="時間を数値で設定">
    {([{ key: 'hours', label: '時間', max: 99 }, { key: 'minutes', label: '分', max: 59 },
      { key: 'seconds', label: '秒', max: 59 }] as const).map(({ key, label, max }) =>
      <label key={key}><input type="number" inputMode="numeric" min="0" max={max} step="1" disabled={disabled}
        value={fields[key]} onChange={(event) => {
          const value = Number(event.currentTarget.value);
          if (!Number.isFinite(value)) return;
          const updated = { ...fields, [key]: clamp(Math.floor(value), max) };
          change((updated.hours * 3600 + updated.minutes * 60 + updated.seconds) * 1000);
        }} /><span>{label}</span></label>)}
  </div>;
}

export default function Timer() {
  const [data, setData] = useStored(TIMERS_KEY, INITIAL_TIMERS);
  const [selection, select] = useState(preferTimer() ?? data.timers[0]?.id ?? '');
  const [showPreset, setShowPreset] = useState(false);
  const [presetName, setPresetName] = useState('');
  const timer = data.timers.find((item) => item.id === selection) ?? data.timers[0];
  const running = data.timers.some((item) => item.endsAt !== null);
  const now = useTimeSample(running, Date.now, 250);
  const phase = timer ? timerPhase(timer, now) : 'ready';
  const editable = phase === 'ready' || phase === 'finished';
  const active = data.timers.filter((entry) => timerPhase(entry, now) === 'running').length;
  const patch = (updated: (entry: TimerEntry) => TimerEntry) => {
    if (timer) setData((old) => ({ ...old, timers: old.timers.map((item) => item.id === timer.id ? updated(item) : item) }));
  };
  const updateDuration = (duration: number) => patch((item) => resetTimer(item, duration));
  const choose = (id: string) => {
    preferTimer(id);
    select(id);
    setShowPreset(false);
  };
  const add = () => {
    const id = addExternalTimer('タイマー ' + (data.timers.length + 1), 5 * 60_000);
    if (id) choose(id);
  };
  const remove = () => {
    if (!timer) return;
    setData((old) => ({ ...old, timers: old.timers.filter((item) => item.id !== timer.id) }));
    setShowPreset(false);
    notify((timer.label || 'タイマー') + 'を削除しました');
  };
  const start = () => {
    if (!timer?.durationMs) return;
    primeAudio();
    playSound('tick');
    patch((item) => resumeTimer(item, Date.now()));
  };
  const pause = () => {
    playSound('tick');
    patch((item) => pauseTimer(item, Date.now()));
  };
  const applyPreset = (preset: TimerPreset) => {
    if (!editable) return;
    patch((item) => resetTimer({ ...item, tone: preset.tone }, preset.durationMs));
  };
  const savePreset = () => {
    if (!timer?.durationMs) return;
    if (data.presets.length >= MAX_PRESETS) {
      notify('プリセットは24件まで登録できます');
      return;
    }
    const preset: TimerPreset = {
      id: nextTimeId(), label: presetName.trim() || durationLabel(timer.durationMs),
      durationMs: timer.durationMs, tone: timer.tone,
    };
    setData((old) => ({ ...old, presets: [...old.presets, preset] }));
    setShowPreset(false);
    notify('プリセットを登録しました');
  };

  return <div className="app-view time-app">
    <header className="time-heading">
      <div><p className="app-kicker" lang="en">TIMEKEEPING</p><h1 className="app-title">タイマー</h1></div>
      <button className="btn time-heading-action" type="button" onClick={add}><Plus size={18} aria-hidden="true" />タイマーを追加</button>
    </header>

    <div className="time-console">
      <section className="time-main" aria-label="タイマーの操作">
        {timer ? <>
          <div className="time-stage">
            <TimerDial key={timer.id} timer={timer} updateDuration={updateDuration} />
          </div>
          <div className="time-controls">
            <button className="btn time-minor-action" type="button" onClick={() => updateDuration(timer.durationMs)}
                disabled={phase === 'ready'}><RotateCcw size={18} aria-hidden="true" />リセット</button>
            {phase === 'running' ?
              <button className="btn primary time-primary-action" type="button" onClick={pause}><Pause size={19} aria-hidden="true" />一時停止</button> :
              <button className="btn primary time-primary-action" type="button" onClick={start} disabled={timer.durationMs === 0}>
                <Play size={19} aria-hidden="true" />{phase === 'paused' ? '再開' : phase === 'finished' ? 'もう一度開始' : '開始'}
              </button>}
          </div>
        </> : <div className="time-empty">
          <Clock3 size={45} aria-hidden="true" /><h2>タイマーがありません</h2>
          <button className="btn primary" type="button" onClick={add}><Plus size={18} aria-hidden="true" />最初のタイマーを追加</button>
        </div>}
      </section>

      <aside className="time-side" aria-label="タイマーの一覧と設定">
        <section className="time-section">
          <header><h2>タイマー一覧</h2><span className={`time-section-count${active ? ' is-live' : ''}`}>{active}件 稼働中</span></header>
          {!!data.timers.length && <ul className="time-queue">{data.timers.map((item) => {
            const current = timerPhase(item, now);
            return <li key={item.id}><button type="button" className="time-queue-row"
                aria-pressed={item.id === timer?.id} onClick={() => choose(item.id)}>
              <span className={`time-queue-indicator time-queue-${current}`} aria-hidden="true" />
              <span className="time-queue-name">{item.label || 'タイマー'}</span>
              <span className="time-queue-status">{phaseText[current]}</span>
              <strong>{timerReadout(timerRemaining(item, now))}</strong>
            </button></li>;
          })}</ul>}
          {!data.timers.length && <p className="time-empty-inline">登録はありません</p>}
        </section>

        {timer && <>
          <section className="time-section time-config">
            <header><h2>タイマー設定</h2>
              <button type="button" className="time-icon-btn" aria-label="選択中のタイマーを削除" onClick={remove}>
                <Trash2 size={17} aria-hidden="true" />
              </button>
            </header>
            <label className="time-name-field"><span>名前</span><input maxLength={LABEL_MAX} value={timer.label}
              onChange={(event) => patch((item) => ({ ...item, label: event.target.value }))}
              onBlur={(event) => {
                const label = event.target.value.trim() || 'タイマー';
                if (label !== timer.label) patch((item) => ({ ...item, label }));
              }} /></label>
            <TimerNumberInputs timer={timer} disabled={!editable} change={updateDuration} />
            <div className="time-tone">
              <label><Bell size={16} aria-hidden="true" />終了音<select value={timer.tone}
                onChange={(event) => patch((item) => ({ ...item, tone: event.target.value as Tone }))}>
                {Object.entries(TONES).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
              </select></label>
              <button type="button" className="time-icon-btn" aria-label="終了音を試聴"
                onClick={() => {
                  const { sound, volume } = readStored('preferences', defaultPreferences);
                  if (!sound || volume === 0) {
                    notify('設定でサウンドをオンにして音量を上げると試聴できます');
                    return;
                  }
                  primeAudio();
                  playSound('done', timer.tone);
                }}><AudioLines size={19} aria-hidden="true" /></button>
            </div>
          </section>

          <section className="time-section">
            <header><h2>プリセット</h2>
              <button className="time-icon-btn" type="button" aria-expanded={showPreset}
                aria-label={showPreset ? 'プリセット登録を閉じる' : 'プリセットを登録'}
                onClick={() => { setPresetName(durationLabel(timer.durationMs)); setShowPreset(!showPreset); }}>
                {showPreset ? <X size={19} aria-hidden="true" /> : <CirclePlus size={19} aria-hidden="true" />}
              </button>
            </header>
            {showPreset && <form className="time-preset-form" onSubmit={(event) => { event.preventDefault(); savePreset(); }}>
              <input aria-label="プリセット名" value={presetName} maxLength={LABEL_MAX} autoFocus onChange={(event) => setPresetName(event.target.value)} />
              <button className="time-icon-btn" type="submit" aria-label="プリセットを保存" disabled={!timer.durationMs}><Check size={19} aria-hidden="true" /></button>
            </form>}
            <div className="time-preset-list">
              {fixedPresets.map((preset) => <button key={preset.id} className="btn time-preset" type="button"
                disabled={!editable} onClick={() => applyPreset(preset)}>{preset.label}</button>)}
              {data.presets.map((preset) => <div className="time-custom-preset" key={preset.id}>
                <button className="btn time-preset" type="button" disabled={!editable} onClick={() => applyPreset(preset)}>{preset.label}</button>
                <button className="time-icon-btn" type="button" aria-label={preset.label + 'を削除'}
                  onClick={() => setData((old) => ({ ...old, presets: old.presets.filter((item) => item.id !== preset.id) }))}>
                  <X size={15} aria-hidden="true" />
                </button>
              </div>)}
            </div>
          </section>
        </>}
      </aside>
    </div>
  </div>;
}
