import { ArrowLeft, Check, CornerDownLeft, Ellipsis, Search, Timer, X } from 'lucide-react';
import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { appIds, apps, defaultPreferences, home, settings } from './config';
import type { AppId, Route } from './config';
import Home from './Home';
import { TimerWatchdog, TimeStatus } from './apps/time-services';
import { notify, playSound, primeAudio, startPersistence, useNotification, useStored } from './state';

const loaders = {
  timer: () => import('./apps/Timer'),
  calculator: () => import('./apps/Calculator'),
  notes: () => import('./apps/Notes'),
  world: () => import('./apps/World'),
  calendar: () => import('./apps/Calendar'),
  stopwatch: () => import('./apps/Stopwatch'),
  convert: () => import('./apps/Convert'),
  random: () => import('./apps/Random'),
  settings: () => import('./Settings'),
};
const pages = {
  timer: lazy(loaders.timer), calculator: lazy(loaders.calculator), notes: lazy(loaders.notes),
  world: lazy(loaders.world), calendar: lazy(loaders.calendar), stopwatch: lazy(loaders.stopwatch),
  convert: lazy(loaders.convert), random: lazy(loaders.random), settings: lazy(loaders.settings),
};
const preloaded = new Set<Route>();

function getRoute(): Route {
  const route = location.hash.replace(/^#\/?/, '');
  return route === 'settings' || appIds.includes(route as AppId) ? route as Route : 'home';
}

function warm(route: Exclude<Route, 'home'>) {
  if (preloaded.has(route)) return;
  void loaders[route]().then(() => preloaded.add(route)).catch(() => undefined);
}

function href(route: Route) {
  return route === 'home' ? '#/' : '#/' + route;
}

function isMouseNav(event: MouseEvent) {
  return !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.button === 0;
}

export function Mark({ size = 22 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M2 20V6l4-2 6 7 6-7 4 2v14h-4V10l-6 7-6-7v10z" />
  </svg>;
}

class ToolBoundary extends Component<{ children: ReactNode; close: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <section className="app-view view-error">
      <h1>画面を読み込めませんでした</h1>
      <p>ホームへ戻り、もう一度アプリを開いてください。</p>
      <button type="button" className="btn" onClick={this.props.close}>ホームへ戻る</button>
    </section>;
    return this.props.children;
  }
}

function Command({ onGo, onClose }: { onGo: (route: Route) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const words = query.toLocaleLowerCase('ja').normalize('NFKC').trim().split(/\s+/).filter(Boolean);
  const routes = ['home', ...appIds, 'settings'] as Route[];
  const matches = routes.filter((route) => {
    const app = route === 'home' ? home : route === 'settings' ? settings : apps[route];
    const text = (app.name + ' ' + app.english + ' ' + ('keywords' in app ? app.keywords : '')).toLocaleLowerCase('ja');
    return words.every((word) => text.includes(word));
  });
  useEffect(() => {
    const popup = dialog.current;
    popup?.showModal();
    return () => { if (popup?.open) popup.close(); };
  }, []);

  return (
    <dialog ref={dialog} onClose={onClose} className="mono-dialog command-dialog" aria-labelledby="command-heading"
      onClick={(event) => { if (event.target === event.currentTarget) {
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
          event.currentTarget.close();
        }
      } }}>
      <h2 id="command-heading" className="sr-only">アプリを検索</h2>
      <div className="command-search">
        <Search size={20} aria-hidden="true" />
        <input type="search" autoFocus role="combobox" aria-label="アプリを検索" aria-expanded="true"
          aria-controls="command-results" aria-autocomplete="list" aria-activedescendant={matches[index] ? 'result-' + matches[index] : undefined}
          value={query} placeholder="アプリを検索" onChange={(event) => { setQuery(event.target.value); setIndex(0); }}
          onKeyDown={(event) => {
            if (!matches.length) return;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              const change = event.key === 'ArrowDown' ? 1 : -1;
              const next = (index + change + matches.length) % matches.length;
              setIndex(next);
              document.getElementById('result-' + matches[next])?.scrollIntoView({ block: 'nearest' });
            }
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onGo(matches[index]);
            }
          }} />
        <button className="icon-btn" type="button" aria-label="検索を閉じる" onClick={() => dialog.current?.close()}><X size={18} /></button>
      </div>
      <ul id="command-results" className="command-results" role="listbox" aria-label="検索結果">
        {matches.map((route, row) => {
          const app = route === 'home' ? home : route === 'settings' ? settings : apps[route];
          const Icon = app.icon;
          return <li id={'result-' + route} key={route} role="option" aria-selected={row === index}
            onPointerMove={() => { if (row !== index) setIndex(row); }} onClick={() => onGo(route)}>
            <Icon size={18} /><strong>{app.name}</strong><small lang="en">{app.english}</small>
            {row === index && <CornerDownLeft size={16} className="command-enter" />}
          </li>;
        })}
      </ul>
      {!matches.length && <p className="command-empty" role="status">該当するアプリがありません。</p>}
    </dialog>
  );
}

export default function App() {
  const [route, setRoute] = useState<Route>(getRoute);
  const [command, setCommand] = useState(false);
  const [prefs, setPrefs] = useStored('preferences', defaultPreferences);
  const toast = useNotification();
  const stage = useRef<HTMLElement>(null);
  const first = useRef(true);
  const searchButton = useRef<HTMLButtonElement>(null);

  const go = useCallback((next: Route, from?: HTMLElement) => {
    if (next === route) return;
    const rect = from?.getBoundingClientRect();
    const origin = stage.current?.getBoundingClientRect();
    if (rect && origin) {
      stage.current?.style.setProperty('--launch-x', Math.max(0, Math.min(origin.width, rect.left + rect.width / 2 - origin.left)) + 'px');
      stage.current?.style.setProperty('--launch-y', Math.max(0, rect.top + rect.height / 2 - origin.top) + 'px');
    } else {
      stage.current?.style.setProperty('--launch-x', '50%');
      stage.current?.style.setProperty('--launch-y', '15%');
    }
    if (next !== 'home') warm(next);
    history.pushState({ mono: true }, '', href(next));
    const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const transitionDocument = document as Document & { startViewTransition?: (fn: () => void) => { finished: Promise<void>; ready: Promise<void> } };
    if ((next === 'home' || preloaded.has(next)) && transitionDocument.startViewTransition && !prefersReduced) {
      const transition = transitionDocument.startViewTransition(() => flushSync(() => setRoute(getRoute())));
      void transition.finished.catch(() => undefined);
      void transition.ready.catch(() => undefined);
    } else {
      setRoute(next);
    }
    if (next !== 'home' && next !== 'settings') {
      setPrefs((previous) => ({
        ...previous, usage: { ...previous.usage, [next]: Math.min(999999, (previous.usage[next] ?? 0) + 1) },
      }));
    }
    playSound('tick');
  }, [route, setPrefs]);

  useEffect(() => {
    startPersistence();
    const followHash = () => setRoute(getRoute());
    const shortcuts = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommand((open) => !open);
      }
      if (event.isTrusted && !event.repeat) primeAudio();
    };
    document.addEventListener('pointerdown', primeAudio, { passive: true });
    document.addEventListener('keydown', shortcuts);
    addEventListener('popstate', followHash);
    addEventListener('hashchange', followHash);
    return () => {
      document.removeEventListener('pointerdown', primeAudio);
      document.removeEventListener('keydown', shortcuts);
      removeEventListener('popstate', followHash);
      removeEventListener('hashchange', followHash);
    };
  }, []);

  useLayoutEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const effective = prefs.theme === 'system' ? (media.matches ? 'dark' : 'light') : prefs.theme;
      document.documentElement.dataset.theme = effective;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', effective === 'light' ? '#eeeae2' : effective === 'glass' ? '#1f2831' : '#151618');
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [prefs.theme]);

  useEffect(() => {
    const current = route === 'home' ? 'ワークスペース' : route === 'settings' ? settings.name : apps[route].name;
    document.title = 'MONO — ' + current;
    if (first.current) first.current = false;
    else {
      window.scrollTo({ top: 0, behavior: 'instant' });
      stage.current?.focus({ preventScroll: true });
    }
  }, [route]);

  const navLink = (id: Route, label: string, Icon: typeof home.icon, className = '') =>
    <a key={id} href={href(id)} className={'nav-link ' + className} aria-current={route === id ? 'page' : undefined} title={label}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse' && id !== 'home') warm(id); }}
      onFocus={() => { if (id !== 'home') warm(id); }}
      onClick={(event) => { if (isMouseNav(event)) { event.preventDefault(); go(id, event.currentTarget); } }}>
      <Icon size={21} strokeWidth={1.65} /><span>{label}</span>
    </a>;
  const ActivePage = route === 'home' ? null : pages[route];
  const currentName = route === 'home' ? 'ホーム' : route === 'settings' ? settings.name : apps[route].name;
  const handleOpen = (id: 'timer' | 'stopwatch') => go(id);
  const closeCommand = () => {
    setCommand(false);
    searchButton.current?.focus({ preventScroll: true });
  };

  return (
    <div className="mono-shell">
      <a className="skip-link" href="#workspace-main" onClick={(event) => {
        event.preventDefault();
        stage.current?.focus();
        stage.current?.scrollIntoView();
      }}>本文へ移動</a>
      <TimerWatchdog />
      <aside className="desktop-rail">
        <a href={href('home')} className="brand-mark" aria-label="MONO ホーム"
          onClick={(event) => { if (isMouseNav(event)) { event.preventDefault(); go('home', event.currentTarget); } }}><Mark /></a>
        <nav className="rail-links" aria-label="アプリのナビゲーション">
          {navLink('home', 'ホーム', home.icon)}
          <span className="rail-rule" aria-hidden="true" />
          {prefs.order.map((id) => navLink(id, apps[id].name, apps[id].icon))}
          {navLink('settings', '設定', settings.icon, 'rail-settings')}
        </nav>
      </aside>
      <div className="mono-main">
        <header className="mono-header">
          <div className="header-identity">
            <a href={href('home')} className="wordmark" aria-label="MONO ホーム"
              onClick={(event) => { if (isMouseNav(event)) { event.preventDefault(); go('home', event.currentTarget); } }}>
              <span className="small-mark"><Mark size={17} /></span>MONO<span className="wordmark-period">.</span>
            </a>
            <span className="header-rule" aria-hidden="true" />
            <span className="header-current">{currentName}</span>
          </div>
          <div className="header-live"><TimeStatus onOpen={handleOpen} /></div>
          <div className="header-actions">
            <button ref={searchButton} className="header-search" type="button" onClick={() => setCommand(true)} aria-label="アプリを検索">
              <Search size={17} /><span>アプリを検索</span><kbd><span aria-hidden="true">⌘</span> K</kbd>
            </button>
            <button className="icon-btn header-settings" type="button" onClick={(event) => go('settings', event.currentTarget)}
              aria-label="設定を開く"><Ellipsis size={19} /></button>
          </div>
        </header>
        <main id="workspace-main" className={'stage ' + (route === 'home' ? 'stage-home' : 'stage-app')} ref={stage} tabIndex={-1}>
          <div className="stage-content" key={route}>
            {route !== 'home' && <button className="back-link" type="button" onClick={(event) => go('home', event.currentTarget)}>
              <ArrowLeft size={16} />ホーム
            </button>}
            <ToolBoundary key={route} close={() => go('home')}>
              {ActivePage ? <Suspense fallback={<div className="view-loading" role="status">開いています…</div>}><ActivePage /></Suspense> :
                <Home go={go} warm={warm} />}
            </ToolBoundary>
          </div>
        </main>
      </div>
      <nav className="mobile-dock" aria-label="モバイルナビゲーション">
        {navLink('home', 'ホーム', home.icon)}
        <button type="button" className="nav-link" onClick={() => setCommand(true)}><Search size={21} strokeWidth={1.65} /><span>検索</span></button>
        {navLink('timer', 'タイマー', Timer)}
        {navLink('settings', '設定', settings.icon)}
      </nav>
      {command && <Command onGo={(id) => { setCommand(false); go(id); }} onClose={closeCommand} />}
      <div className="sr-only" role="status">{toast}</div>
      {toast && <div className="toast"><Check size={16} /><span>{toast}</span>
        <button className="icon-btn" type="button" aria-label="通知を閉じる" onClick={() => notify('')}><X size={15} /></button>
      </div>}
    </div>
  );
}
