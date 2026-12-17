import { lazy, Suspense, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, LayoutGrid, Grip, PanelsTopLeft, SlidersHorizontal,
} from 'lucide-react';
import { appIds, apps, defaultPreferences, widgetNames } from './config';
import type { AppId, Route, WidgetId } from './config';
import { Instrument } from './ClockFace';
import { useStored } from './state';

import { TimerWidget } from './apps/time-services';
const CalendarWidget = lazy(() => import('./apps/Calendar').then(({ CalendarWidget }) => ({ default: CalendarWidget })));
const NotesWidget = lazy(() => import('./apps/Notes').then(({ NotesWidget }) => ({ default: NotesWidget })));
const widgetRoutes = { timers: 'timer', calendar: 'calendar', notes: 'notes' } as const;
const dateFormat = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'full' });

type Go = (route: Route, source?: HTMLElement) => void;

function WidgetContent({ kind, go }: { kind: WidgetId; go: Go }) {
  if (kind === 'timers') return <TimerWidget onOpen={go} />;
  if (kind === 'calendar') return <CalendarWidget onOpen={() => go('calendar')} />;
  return <NotesWidget onOpen={() => go('notes')} />;
}

function Launcher({ go, warm }: { go: Go; warm: (app: AppId) => void }) {
  const [prefs, setPrefs] = useStored('preferences', defaultPreferences);
  const [editing, setEditing] = useState(false);
  const [drag, setDrag] = useState<{ id: AppId; target: AppId } | null>(null);
  const press = useRef<{ id: AppId; fromX: number; fromY: number; timer?: ReturnType<typeof setTimeout> } | null>(null);
  const pressTarget = useRef<AppId | null>(null);
  const suppressClick = useRef(0);
  const order = prefs.order;

  function move(id: AppId, target: AppId) {
    if (id === target) return;
    setPrefs((previous) => {
      const copy = previous.order.filter((entry) => entry !== id);
      copy.splice(previous.order.indexOf(target), 0, id);
      return { ...previous, order: copy };
    });
  }

  function pointerDown(event: PointerEvent<HTMLElement>, id: AppId, handle = false) {
    if (event.button !== 0 || !event.isPrimary) return;
    const anchor = event.currentTarget;
    press.current = { id, fromX: event.clientX, fromY: event.clientY };
    function start() {
      pressTarget.current = id;
      setEditing(true);
      setDrag({ id, target: id });
      try { anchor.setPointerCapture(event.pointerId); } catch { /* pointer can be released before long press */ }
    }
    if (handle) start();
    else if (!editing) press.current.timer = setTimeout(start, 450);
  }

  function pointerMove(event: PointerEvent) {
    const origin = press.current;
    if (!origin) return;
    if (!pressTarget.current) {
      if (Math.hypot(origin.fromX - event.clientX, origin.fromY - event.clientY) > 9) clearTimeout(origin.timer);
      return;
    }
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-launcher-id]')?.dataset.launcherId as AppId | undefined;
    if (!target || !appIds.includes(target) || target === pressTarget.current) return;
    pressTarget.current = target;
    setDrag({ id: origin.id, target });
  }

  function pointerEnd(commit: boolean) {
    const source = press.current;
    if (!source) return;
    clearTimeout(source.timer);
    if (pressTarget.current) {
      if (commit) move(source.id, pressTarget.current);
      suppressClick.current = Date.now() + 450;
      pressTarget.current = null;
      setDrag(null);
    }
    press.current = null;
  }

  return (
    <section className="launcher" aria-labelledby="launcher-title">
      <div className="home-section-heading">
        <h2 id="launcher-title"><LayoutGrid size={16} />アプリ</h2>
        <button className="quiet-button" type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}>
          {editing ? '完了' : '並べ替え'}
        </button>
      </div>
      <ul className="launcher-grid" onPointerMove={pointerMove} onPointerUp={() => pointerEnd(true)}
        onPointerCancel={() => pointerEnd(false)} onPointerLeave={(event) => {
          if (!pressTarget.current && event.pointerType === 'mouse') pointerEnd(false);
        }}>
        {order.map((id, index) => {
          const { icon: Icon, name, english, tint } = apps[id];
          return (
            <li key={id} data-launcher-id={id} className={'launcher-cell' + (drag?.target === id ? ' is-drop' : '') + (drag?.id === id ? ' is-drag' : '')}>
              <a href={'#/' + id} className="launcher-tile" data-tint={tint}
                onPointerDown={(event) => pointerDown(event, id)}
                onContextMenu={(event) => { if (editing || press.current) event.preventDefault(); }}
                onPointerEnter={(event) => { if (event.pointerType === 'mouse' && !editing) warm(id); }}
                onFocus={() => { if (!editing) warm(id); }}
                onClick={(event) => {
                  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
                  event.preventDefault();
                  if (!editing && Date.now() >= suppressClick.current) go(id, event.currentTarget);
                }}>
                <span className="launcher-icon"><Icon size={23} strokeWidth={1.6} /></span>
                <span className="launcher-label"><strong>{name}</strong><small lang="en">{english}</small></span>
                {!editing && <ArrowUpRight size={16} className="launcher-arrow" aria-hidden="true" />}
              </a>
              {editing && <div className="order-actions">
                <button type="button" className="icon-btn drag-grip" aria-label={name + 'をドラッグ'}
                  onPointerDown={(event) => pointerDown(event, id, true)}><Grip size={18} /></button>
                <button type="button" className="icon-btn" aria-label={name + 'を前へ'} disabled={!index}
                  onClick={() => move(id, order[index - 1])}><ArrowLeft size={16} /></button>
                <button type="button" className="icon-btn" aria-label={name + 'を後ろへ'} disabled={index === order.length - 1}
                  onClick={() => move(id, order[index + 1])}><ArrowRight size={16} /></button>
              </div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function Home({ go, warm }: { go: Go; warm: (app: AppId) => void }) {
  const [prefs, setPrefs] = useStored('preferences', defaultPreferences);
  const [widgetsEdit, setWidgetsEdit] = useState(false);
  const visibleWidgets = prefs.widgets.filter((id) => prefs.visible.includes(id));
  const frequent = [...prefs.order].filter((id) => (prefs.usage[id] ?? 0) > 0)
    .sort((a, b) => (prefs.usage[b] ?? 0) - (prefs.usage[a] ?? 0)).slice(0, 3);
  function reorderWidget(id: WidgetId, shift: number) {
    setPrefs((previous) => {
      const order = [...previous.widgets];
      const index = order.indexOf(id);
      if (index + shift < 0 || index + shift >= order.length) return previous;
      [order[index], order[index + shift]] = [order[index + shift], order[index]];
      return { ...previous, widgets: order };
    });
  }

  return (
    <article className="home-view">
      <header className="workspace-heading">
        <div><p className="workspace-date">{dateFormat.format(new Date())}</p><h1>ワークスペース</h1></div>
        <button type="button" className="quiet-button workspace-settings" onClick={(event) => go('settings', event.currentTarget)}>
          <SlidersHorizontal size={16} /><span>カスタマイズ</span>
        </button>
      </header>
      <div className={'workspace-layout' + (visibleWidgets.length || widgetsEdit ? '' : ' widgets-hidden')}>
        <Instrument openWorld={() => go('world')} />
        {(visibleWidgets.length > 0 || widgetsEdit) && <aside className="widgets" aria-label="ウィジェット">
          <div className="widgets-bar">
            <h2><PanelsTopLeft size={16} />ウィジェット</h2>
            <button className="quiet-button" type="button" aria-pressed={widgetsEdit}
              onClick={() => setWidgetsEdit(!widgetsEdit)}>{widgetsEdit ? '完了' : '編集'}</button>
          </div>
          {(widgetsEdit ? prefs.widgets : visibleWidgets).map((kind, index) =>
            <section className="widget" key={kind} aria-labelledby={'widget-title-' + kind}>
              <div className="widget-heading">
                <h3 id={'widget-title-' + kind}>{widgetNames[kind]}</h3>
                {widgetsEdit ?
                  <div className="widget-edit-controls">
                    <button className="icon-btn" type="button" aria-label={widgetNames[kind] + 'を上へ'} disabled={!index}
                      onClick={() => reorderWidget(kind, -1)}><ArrowUp size={15} /></button>
                    <button className="icon-btn" type="button" aria-label={widgetNames[kind] + 'を下へ'} disabled={index === prefs.widgets.length - 1}
                      onClick={() => reorderWidget(kind, 1)}><ArrowDown size={15} /></button>
                    <input type="checkbox" checked={prefs.visible.includes(kind)} aria-label={widgetNames[kind] + 'を表示'}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setPrefs((old) => ({ ...old, visible: checked ? [...old.visible, kind] : old.visible.filter((id) => id !== kind) }));
                      }} />
                  </div> :
                  <button className="icon-btn widget-launch" type="button" aria-label={widgetNames[kind] + 'を開く'}
                    onClick={(event) => go(widgetRoutes[kind], event.currentTarget)}><ArrowUpRight size={16} /></button>}
              </div>
              {prefs.visible.includes(kind) && <Suspense fallback={<div className="widget-pending" aria-hidden="true" />}>
                <WidgetContent kind={kind} go={go} />
              </Suspense>}
            </section>,
          )}
        </aside>}
      </div>
      <Launcher go={go} warm={warm} />
      {frequent.length > 0 && <section className="frequent" aria-label="よく使うアプリ">
        <h2>よく使う</h2>
        {frequent.map((id) => {
          const Icon = apps[id].icon;
          return <button type="button" className="quiet-button" key={id} onClick={(event) => go(id, event.currentTarget)}>
            <Icon size={16} />{apps[id].name}
          </button>;
        })}
      </section>}
    </article>
  );
}
