import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { ArrowDownRight, CalendarDays, ChevronLeft, ChevronRight, Clock3, Plus, Timer, Trash2, X } from 'lucide-react';
import { notify, readStored, requestTimer, useStored } from '../state';
import { MAX_DURATION } from './time-model';
import {
  CALENDAR_KEY, DATE_MAX, DATE_MIN, calendarColors, calendarDateLabel, eventStartMs,
  eventTimeForDay, getTodayEvents, isCalendarEvent, isCalendarState, localDateKey, monthStart,
  occurrenceTimeLabel, occurrencesForRange, plusDays, plusMonths, repeatLabels, weekStart,
} from './calendar-model';
import type { CalendarColor, CalendarEvent, Occurrence, RepeatRule } from './calendar-model';
import './calendar.css';

const emptyEvents: CalendarEvent[] = [];
const weekdays = ['月', '火', '水', '木', '金', '土', '日'];
const modes = [['month', '月'], ['week', '週'], ['day', '日']] as const;
type CalendarMode = (typeof modes)[number][0];
type Draft = Omit<CalendarEvent, 'id'>;
type EditorState = { draft: Draft; occurrence?: Occurrence };

function defaultDraft(day: string): Draft {
  return {
    title: '', startDate: day, endDate: day, startTime: '09:00', endTime: '10:00',
    allDay: false, repeat: 'none', repeatUntil: '', color: 'orange', note: '',
  };
}

function useToday() {
  const [today, setToday] = useState(localDateKey);
  useEffect(() => {
    const update = () => setToday(localDateKey());
    const interval = window.setInterval(update, 30_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return today;
}

function useEvents() {
  const [stored, setStored] = useStored<CalendarEvent[]>(CALENDAR_KEY, emptyEvents);
  const validated = useMemo(() => isCalendarState(stored) ? stored : emptyEvents, [stored]);
  return [validated, setStored] as const;
}

export function CalendarWidget({ onOpen }: { onOpen?: () => void }) {
  const [events] = useEvents();
  const today = useToday();
  const rows = useMemo(() => getTodayEvents(events, today), [events, today]);
  return <div className="mono-cal-widget">
    {rows.length ? <ul>{rows.slice(0, 3).map((row) => <li key={row.event.id + row.startDate}>
      <span className={'mono-cal-dot cal-color-' + row.event.color} aria-hidden="true" />
      <span className="mono-cal-widget-title">{row.event.title}</span>
      <time>{row.event.allDay ? '終日' : eventTimeForDay(row, today)}</time>
    </li>)}</ul> : <p>今日の予定はありません</p>}
    {rows.length > 3 && <small>ほか {rows.length - 3} 件</small>}
    {onOpen && <button className="mono-cal-widget-link" type="button" onClick={onOpen}>カレンダーを開く <ArrowDownRight size={14} /></button>}
  </div>;
}

function displayRange(mode: CalendarMode, day: string): [string, string] {
  if (mode === 'day') return [day, day];
  const start = weekStart(mode === 'month' ? monthStart(day) : day);
  return [start, plusDays(start, mode === 'month' ? 41 : 6)];
}

function rangeLabel(mode: CalendarMode, day: string, start: string, end: string) {
  if (mode === 'month') return calendarDateLabel(day, 'month');
  if (mode === 'day') return calendarDateLabel(day);
  return calendarDateLabel(start, 'short') + ' — ' + calendarDateLabel(end, 'short');
}

function CalendarEditor({
  editor, onChange, onClose, onSave, onDelete, error,
}: {
  editor: EditorState;
  onChange: (draft: Draft) => void;
  onClose: () => void;
  onSave: () => void;
  onDelete: () => void;
  error: string;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLInputElement>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [timerPending, setTimerPending] = useState(false);
  const { draft, occurrence } = editor;

  useEffect(() => {
    const dialog = modal.current;
    if (dialog && !dialog.open) dialog.showModal();
    title.current?.focus();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  function field<K extends keyof Draft>(name: K, value: Draft[K]) {
    onChange({ ...draft, [name]: value });
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave();
  }
  function close() {
    modal.current?.close();
    onClose();
  }
  function setTimer() {
    if (!occurrence) return;
    const duration = eventStartMs(occurrence) - Date.now();
    if (duration <= 0) {
      notify('開始時刻を過ぎています');
      return;
    }
    if (duration > MAX_DURATION) {
      notify('予定の開始まで100時間を切ると、タイマーを設定できます');
      return;
    }
    close();
    requestTimer(occurrence.event.title, duration, true);
  }

  const timerAvailable = occurrence && eventStartMs(occurrence) > Date.now() && !occurrence.event.allDay;

  return <dialog
    ref={modal}
    className="mono-cal-dialog"
    aria-labelledby="calendar-editor-heading"
    onCancel={(event) => { event.preventDefault(); close(); }}
  >
    <div className="mono-cal-modal-head">
      <div>
        <p className="app-kicker">CALENDAR</p>
        <h2 id="calendar-editor-heading">{occurrence ? '予定を編集' : '予定を追加'}</h2>
      </div>
      <button type="button" className="mono-cal-icon" aria-label="閉じる" onClick={close}><X size={20} /></button>
    </div>
    <form className="mono-cal-form" onSubmit={submit}>
      {occurrence && occurrence.event.repeat !== 'none' && <p className="mono-cal-form-hint">変更は繰り返しの予定すべてに適用されます。</p>}
      <label className="mono-cal-field">予定の名前
        <input ref={title} type="text" placeholder="例：打ち合わせ" value={draft.title} maxLength={100} required
          onChange={(event) => field('title', event.target.value)} />
      </label>
      <div className="mono-cal-field-row">
        <label className="mono-cal-field">開始日
          <input type="date" value={draft.startDate} min={DATE_MIN} max={DATE_MAX} required
            onChange={(event) => {
              const startDate = event.target.value;
              onChange({ ...draft, startDate, endDate: draft.endDate < startDate || draft.endDate === draft.startDate ? startDate : draft.endDate });
            }} />
        </label>
        <label className="mono-cal-field">終了日
          <input type="date" value={draft.endDate} min={draft.startDate || DATE_MIN} max={DATE_MAX} required
            onChange={(event) => field('endDate', event.target.value)} />
        </label>
      </div>
      <label className="mono-cal-check"><input type="checkbox" checked={draft.allDay} onChange={(event) => field('allDay', event.target.checked)} />終日</label>
      {!draft.allDay && <div className="mono-cal-field-row">
        <label className="mono-cal-field">開始時刻
          <input type="time" value={draft.startTime} required onChange={(event) => field('startTime', event.target.value)} />
        </label>
        <label className="mono-cal-field">終了時刻
          <input type="time" value={draft.endTime} required onChange={(event) => field('endTime', event.target.value)} />
        </label>
      </div>}
      <div className="mono-cal-field-row">
        <label className="mono-cal-field">繰り返し
          <select value={draft.repeat} onChange={(event) => {
            const repeat = event.target.value as RepeatRule;
            onChange({ ...draft, repeat, repeatUntil: repeat === 'none' ? '' : draft.repeatUntil });
          }}>{Object.entries(repeatLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
        </label>
        {draft.repeat !== 'none' && <label className="mono-cal-field">最終日（任意）
          <input type="date" value={draft.repeatUntil} min={draft.startDate || DATE_MIN} max={DATE_MAX}
            onChange={(event) => field('repeatUntil', event.target.value)} />
        </label>}
      </div>
      <fieldset className="mono-cal-swatches">
        <legend>予定の色</legend>
        {Object.entries(calendarColors).map(([key, color]) => <label key={key} className={'cal-color-' + key}>
          <input type="radio" name="event-color" value={key} checked={draft.color === key}
            onChange={() => field('color', key as CalendarColor)} /><span>{color.label}</span>
        </label>)}
      </fieldset>
      <label className="mono-cal-field">メモ（任意）
        <textarea value={draft.note} rows={2} maxLength={1000} onChange={(event) => field('note', event.target.value)} />
      </label>
      {error && <p role="alert" className="mono-cal-error">{error}</p>}
      {timerPending && <div className="mono-cal-confirm">
        <p>この予定が始まるまでのタイマーを追加します。</p>
        <button type="button" className="btn" onClick={() => setTimerPending(false)}>戻る</button>
        <button type="button" className="btn primary" onClick={setTimer}>タイマーを追加</button>
      </div>}
      {deletePending && <div className="mono-cal-confirm">
        <p>{occurrence?.event.repeat === 'none' ? 'この予定を削除しますか？' : '繰り返しの予定をすべて削除しますか？'}</p>
        <button type="button" className="btn" onClick={() => setDeletePending(false)}>戻る</button>
        <button type="button" className="btn mono-cal-danger" onClick={onDelete}>削除する</button>
      </div>}
      {!deletePending && !timerPending && <div className="mono-cal-dialog-actions">
        {occurrence && <button type="button" className="mono-cal-icon" aria-label="予定を削除" onClick={() => setDeletePending(true)}><Trash2 size={18} /></button>}
        {timerAvailable && <button type="button" className="btn mono-cal-timer-button" onClick={() => setTimerPending(true)}><Timer size={17} />タイマー</button>}
        <button type="button" className="btn" onClick={close}>キャンセル</button>
        <button type="submit" className="btn primary">保存</button>
      </div>}
    </form>
  </dialog>;
}

export default function Calendar() {
  const today = useToday();
  const [events, setEvents] = useEvents();
  const [focusDay, setFocusDay] = useState(today);
  const [mode, setMode] = useState<CalendarMode>('month');
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [error, setError] = useState('');
  const [motion, setMotion] = useState('forward');
  const swipe = useRef({ x: 0, y: 0, active: false });
  const frame = useRef<HTMLDivElement>(null);
  const [start, end] = displayRange(mode, focusDay);
  const dayCount = mode === 'month' ? 42 : mode === 'week' ? 7 : 1;
  const occurrences = useMemo(() => occurrencesForRange(events, start, end), [events, start, end]);
  const selectedEvents = occurrences.get(focusDay) ?? [];
  const dates = Array.from({ length: dayCount }, (_, index) => plusDays(start, index));

  function selectDay(day: string, keyboard = false) {
    if (day < DATE_MIN || day > DATE_MAX) return;
    setMotion(day < focusDay ? 'backward' : 'forward');
    setFocusDay(day);
    if (keyboard) requestAnimationFrame(() => frame.current?.querySelector<HTMLButtonElement>('[data-day="' + day + '"]')?.focus());
  }

  function move(direction: number) {
    selectDay(mode === 'month' ? plusMonths(focusDay, direction) : plusDays(focusDay, mode === 'week' ? direction * 7 : direction));
  }

  function handleDateKey(event: KeyboardEvent<HTMLButtonElement>, day: string) {
    const deltas: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (Object.hasOwn(deltas, event.key)) {
      event.preventDefault();
      selectDay(plusDays(day, deltas[event.key]), true);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      selectDay(plusDays(weekStart(day), event.key === 'End' ? 6 : 0), true);
    }
  }

  function pointerStart(event: ReactPointerEvent) {
    if (event.pointerType === 'mouse' || !event.isPrimary) return;
    swipe.current = { x: event.clientX, y: event.clientY, active: true };
  }

  function pointerEnd(event: ReactPointerEvent) {
    if (!swipe.current.active) return;
    const dx = event.clientX - swipe.current.x;
    const dy = event.clientY - swipe.current.y;
    swipe.current.active = false;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6) move(dx < 0 ? 1 : -1);
  }

  function openEditor(occurrence?: Occurrence) {
    setError('');
    setEditor({ occurrence, draft: occurrence ? { ...occurrence.event } : defaultDraft(focusDay) });
  }

  function saveEditor() {
    if (!editor) return;
    const { draft, occurrence } = editor;
    const event = {
      ...draft,
      title: draft.title.trim(),
      note: draft.note.trim(),
      id: occurrence?.event.id ?? globalThis.crypto.randomUUID(),
    };
    if (!isCalendarEvent(event)) {
      setError('名前・日付・時刻を確認してください。1件の予定は31日以内です。');
      return;
    }
    if (!occurrence && events.length >= 500) {
      setError('予定は500件まで登録できます。');
      return;
    }
    setEvents((rows) => {
      const current = isCalendarState(rows) ? rows : emptyEvents;
      if (occurrence) return current.map((row) => row.id === event.id ? event : row);
      return current.length < 500 ? [...current, event] : current;
    });
    if (!readStored(CALENDAR_KEY, emptyEvents).some((row) => row === event)) {
      setError('予定を保存できませんでした。保存容量や、別のタブでの変更を確認してください。');
      return;
    }
    setEditor(null);
    if (draft.startDate !== occurrence?.event.startDate) selectDay(draft.startDate);
    notify(occurrence ? '予定を更新しました' : '予定を追加しました');
  }

  function deleteEvent() {
    const id = editor?.occurrence?.event.id;
    if (!id) return;
    setEvents((rows) => isCalendarState(rows) ? rows.filter((row) => row.id !== id) : emptyEvents);
    if (readStored(CALENDAR_KEY, emptyEvents).some((row) => row.id === id)) {
      setError('予定を削除できませんでした。保存状況を確認してください。');
      return;
    }
    setEditor(null);
    notify('予定を削除しました');
  }

  const calendarBody = mode !== 'day' ? <div className={'mono-cal-days mono-cal-days-' + mode}>
    {weekdays.map((day) => <div className="mono-cal-weekday" key={day}>{day}</div>)}
    {dates.map((day) => {
      const rows = occurrences.get(day) ?? [];
      const current = day === today;
      const active = day === focusDay;
      const external = mode === 'month' && day.slice(0, 7) !== focusDay.slice(0, 7);
      const disabled = day < DATE_MIN || day > DATE_MAX;
      const dayLabel = calendarDateLabel(day) + (rows.length ? '、予定' + rows.length + '件' : '');
      return <button key={day} type="button" data-day={day} disabled={disabled}
        className={'mono-cal-day' + (active ? ' is-selected' : '') + (external ? ' is-external' : '')}
        tabIndex={active ? 0 : -1} aria-label={dayLabel} aria-pressed={active} aria-current={current ? 'date' : undefined}
        onClick={() => selectDay(day)} onKeyDown={(event) => handleDateKey(event, day)}>
        <span className="mono-cal-day-number">{Number(day.slice(-2))}</span>
        <span className="mono-cal-day-entries" aria-hidden="true">
          {rows.slice(0, mode === 'month' ? 2 : 4).map((row) => <span key={row.event.id + row.startDate} className={'mono-cal-preview cal-color-' + row.event.color}>
            <i /><span>{row.event.title}</span>
          </span>)}
          {rows.length > (mode === 'month' ? 2 : 4) && <span className="mono-cal-extra">+{rows.length - (mode === 'month' ? 2 : 4)}</span>}
        </span>
      </button>;
    })}
  </div> : <div className="mono-cal-day-view">
    <time dateTime={focusDay} className="mono-cal-date-big">{Number(focusDay.slice(-2))}<span>日</span></time>
    <div>
      <p>{calendarDateLabel(focusDay)}</p>
      <small>{selectedEvents.length ? selectedEvents.length + '件の予定' : '予定なし'}</small>
    </div>
  </div>;

  return <section className="app-view mono-calendar" aria-labelledby="calendar-heading">
    <header className="mono-cal-header">
      <div>
        <p className="app-kicker">CALENDAR</p>
        <h1 className="app-title" id="calendar-heading">カレンダー</h1>
      </div>
      <button type="button" className="btn primary" onClick={() => openEditor()}><Plus size={18} />予定を追加</button>
    </header>
    <div className="mono-cal-toolbar">
      <div className="mono-cal-pager">
        <button type="button" className="mono-cal-icon" aria-label="前へ" onClick={() => move(-1)}><ChevronLeft size={20} /></button>
        <h2 aria-live="polite">{rangeLabel(mode, focusDay, start, end)}</h2>
        <button type="button" className="mono-cal-icon" aria-label="次へ" onClick={() => move(1)}><ChevronRight size={20} /></button>
      </div>
      <div className="mono-cal-pager">
        <button type="button" className="mono-cal-today" onClick={() => selectDay(today)}>今日</button>
        <div className="segmented mono-cal-segment" role="group" aria-label="カレンダーの表示">
          {modes.map(([key, label]) => <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)}>{label}</button>)}
        </div>
      </div>
    </div>
    <div className={'mono-cal-layout mono-cal-layout-' + mode}>
      <div ref={frame} className="mono-cal-frame" onPointerDown={pointerStart} onPointerUp={pointerEnd} onPointerCancel={() => { swipe.current.active = false; }}>
        <div key={start + mode} className={'mono-cal-page ' + motion}>{calendarBody}</div>
      </div>
      <aside className="mono-cal-agenda" aria-label="選択した日の予定">
        <div className="mono-cal-agenda-head">
          <span><CalendarDays size={17} />{calendarDateLabel(focusDay)}</span>
          <span>{selectedEvents.length} 件</span>
        </div>
        {!selectedEvents.length ? <div className="mono-cal-empty">
          <Clock3 size={23} aria-hidden="true" /><p>予定はありません</p>
          <button type="button" className="btn" onClick={() => openEditor()}><Plus size={15} />この日に追加</button>
        </div> : <ul className="mono-cal-agenda-list">
          {selectedEvents.map((row) => <li key={row.event.id + row.startDate}>
            <button type="button" className={'mono-cal-event cal-color-' + row.event.color} onClick={() => openEditor(row)}>
              <i className="mono-cal-dot" aria-hidden="true" /><span>
                <strong>{row.event.title}</strong>
                <small>{occurrenceTimeLabel(row, focusDay)}{row.event.repeat !== 'none' && ' / ' + repeatLabels[row.event.repeat]}</small>
              </span><ChevronRight size={16} aria-hidden="true" />
            </button>
          </li>)}
        </ul>}
      </aside>
    </div>
    {editor && <CalendarEditor editor={editor} onChange={(draft) => setEditor({ ...editor, draft })}
      onClose={() => setEditor(null)} onSave={saveEditor} onDelete={deleteEvent} error={error} />}
  </section>;
}
