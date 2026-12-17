import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Globe2, Moon, Plus, Search, Sun, X } from 'lucide-react';
import { notify, readStored, useStored } from '../state';
import {
  WORLD_KEY, WORLD_LIMIT, cityById, cityTime, defaultWorldCities, findCities, isDaytime, isWorldState,
  offsetLabel, solarPosition,
} from './world-model';
import type { City } from './world-model';
import './world.css';

const Earth = lazy(() => import('./earth/Earth'));
const homeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

function useClock() {
  const [timestamp, setTimestamp] = useState(() => Math.floor(Date.now() / 1000) * 1000);
  useEffect(() => {
    const sync = () => { if (document.visibilityState === 'visible') setTimestamp(Math.floor(Date.now() / 1000) * 1000); };
    const timer = window.setInterval(sync, 250);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  return timestamp;
}

function AnalogClock({ hour, minute, second, day }: {
  hour: number; minute: number; second: number; day: boolean;
}) {
  const markers = Array.from({ length: 60 }, (_, index) => {
    const theta = index * Math.PI / 30;
    const outer = 47.5;
    const inner = index % 5 ? 45 : 42.4;
    return <line key={index} x1={55 + inner * Math.sin(theta)} y1={55 - inner * Math.cos(theta)}
      x2={55 + outer * Math.sin(theta)} y2={55 - outer * Math.cos(theta)}
      className={index % 5 ? 'mono-world-small-tick' : 'mono-world-big-tick'} />;
  });
  return <svg className="mono-world-analog" viewBox="0 0 110 110" aria-hidden="true">
    <circle cx="55" cy="55" r="51.4" className="mono-world-dial-edge" />
    {markers}
    <text x="55" y="21" textAnchor="middle">12</text>
    <line x1="55" x2="55" y1="58" y2="29" className="mono-world-hour" transform={'rotate(' + (hour * 30 + minute / 2) + ' 55 55)'} />
    <line x1="55" x2="55" y1="61" y2="18" className="mono-world-minute" transform={'rotate(' + (minute * 6 + second / 10) + ' 55 55)'} />
    <line x1="55" x2="55" y1="65" y2="14" className="mono-world-second" transform={'rotate(' + second * 6 + ' 55 55)'} />
    <circle cx="55" cy="55" r="3" className={day ? 'mono-world-center-day' : 'mono-world-center-night'} />
  </svg>;
}

function CitySearch({ current, onClose, onAdd }: {
  current: string[]; onClose: () => void; onAdd: (city: City) => void;
}) {
  const [query, setQuery] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const matches = useMemo(() => findCities(query, current), [query, current]);

  useEffect(() => {
    const open = dialog.current;
    if (open && !open.open) open.showModal();
    input.current?.focus();
    return () => { if (open?.open) open.close(); };
  }, []);
  function close() {
    dialog.current?.close();
    onClose();
  }

  return <dialog ref={dialog} aria-labelledby="world-search-heading" className="mono-world-search"
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <header>
      <div><p className="app-kicker">CITY INDEX</p><h2 id="world-search-heading">都市を追加</h2></div>
      <button className="mono-world-icon" type="button" aria-label="閉じる" onClick={close}><X size={20} /></button>
    </header>
    <label className="mono-world-search-field">
      <Search size={18} aria-hidden="true" />
      <input ref={input} type="search" aria-label="都市名・国名を検索" placeholder="都市名・国名を検索" value={query}
        maxLength={80} onChange={(event) => setQuery(event.target.value)} />
    </label>
    <p className="mono-world-search-count" role="status">{matches.length}件の都市</p>
    <ul className="mono-world-search-results">{matches.map((city) => <li key={city.id}>
      <button type="button" onClick={() => { onAdd(city); close(); }}>
        <span><strong>{city.name}</strong><small>{city.country}</small></span><Plus size={18} aria-hidden="true" />
      </button>
    </li>)}</ul>
    {!matches.length && <p className="mono-world-empty">該当する都市がありません。</p>}
  </dialog>;
}

function earthCoordinates(city: City) {
  const lat = Math.abs(city.latitude).toFixed(1) + '°' + (city.latitude < 0 ? 'S' : 'N');
  const lon = Math.abs(city.longitude).toFixed(1) + '°' + (city.longitude < 0 ? 'W' : 'E');
  return lat + '  /  ' + lon;
}

export default function World() {
  const [stored, setStored] = useStored<string[]>(WORLD_KEY, defaultWorldCities);
  const ids = isWorldState(stored) ? stored : defaultWorldCities;
  const [selected, setSelected] = useState(ids[0]);
  const [search, setSearch] = useState(false);
  const timestamp = useClock();
  const minuteStamp = Math.floor(timestamp / 60_000) * 60_000;
  const solar = useMemo(() => solarPosition(minuteStamp), [minuteStamp]);
  const active = cityById.get(ids.includes(selected) ? selected : ids[0]);
  const local = cityTime(timestamp, homeZone);
  const readout = active ? cityTime(timestamp, active.zone) : null;
  const day = active ? isDaytime(active, minuteStamp) : false;

  function add(city: City) {
    if (ids.includes(city.id) || ids.length >= WORLD_LIMIT) return;
    setStored((items) => {
      const rows = isWorldState(items) ? items : defaultWorldCities;
      return rows.includes(city.id) || rows.length >= WORLD_LIMIT ? rows : [...rows, city.id];
    });
    if (readStored(WORLD_KEY, defaultWorldCities).includes(city.id)) {
      setSelected(city.id);
      notify(city.name + 'を追加しました');
    }
  }

  function remove(city: City) {
    setStored((items) => (isWorldState(items) ? items : defaultWorldCities).filter((id) => id !== city.id));
    if (!readStored(WORLD_KEY, defaultWorldCities).includes(city.id)) notify(city.name + 'を削除しました');
  }

  return <section className="app-view mono-world" aria-labelledby="world-heading">
    <header className="mono-world-header">
      <div>
        <p className="app-kicker">WORLD CLOCK</p>
        <h1 className="app-title" id="world-heading">世界時計</h1>
      </div>
      <button type="button" className="btn primary" disabled={ids.length >= WORLD_LIMIT}
        onClick={() => setSearch(true)}><Plus size={18} /> 都市を追加</button>
    </header>
    <div className="mono-world-stage">
      <div className="mono-world-observation">
        <div className="mono-world-face-head">
          <span className="mono-world-coordinate"><i />{active ? earthCoordinates(active) : 'EARTH / UTC'}</span>
          {active && <span className="mono-world-day-tag">{day ? <Sun size={15} /> : <Moon size={15} />}{day ? '昼' : '夜'}</span>}
        </div>
        {active && readout ? <>
          <div className="mono-world-readout">
            <h2>{active.name}</h2>
            <div className="mono-world-digital"><time dateTime={readout.text}>{readout.text}</time>
              <span className="mono-world-seconds" aria-hidden="true">{String(readout.second).padStart(2, '0')}</span>
            </div>
            <p><span>{offsetLabel(readout.offsetMinutes, 'UTC')}</span><span>{offsetLabel(readout.offsetMinutes - local.offsetMinutes)}</span></p>
          </div>
          <AnalogClock hour={readout.hour} minute={readout.minute} second={readout.second} day={day} />
        </> : <div className="mono-world-readout">
          <h2>都市を登録</h2><p>時計を表示する都市を追加できます。</p>
          <button type="button" className="btn" onClick={() => setSearch(true)}>都市を選ぶ <ChevronRight size={14} /></button>
        </div>}
      </div>
      <Suspense fallback={<div className="mono-world-globe-loading" role="status"><Globe2 size={29} /> 地球儀を読み込み中</div>}>
        <Earth city={active} solar={solar} />
      </Suspense>
    </div>
    <div className="mono-world-cities-title"><h2>登録した都市</h2><span>{ids.length.toString().padStart(2, '0')} / {WORLD_LIMIT}</span></div>
    {ids.length ? <ul className="mono-world-cities">
      {ids.map((id) => {
        const city = cityById.get(id);
        if (!city) return null;
        const clock = cityTime(timestamp, city.zone);
        const diff = Math.round((clock.day - local.day) / 86_400_000);
        const daylight = isDaytime(city, minuteStamp);
        return <li key={id}>
          <button type="button" className="mono-world-city" aria-pressed={id === active?.id} onClick={() => setSelected(id)}>
            <span className="mono-world-city-icon" aria-label={daylight ? '昼' : '夜'}>{daylight ? <Sun size={17} /> : <Moon size={16} />}</span>
            <span className="mono-world-city-name"><strong>{city.name}</strong><small>{city.country}</small></span>
            <span className="mono-world-city-offset">{offsetLabel(clock.offsetMinutes - local.offsetMinutes)}</span>
            {diff !== 0 && <span className="mono-world-city-day">{diff === -1 ? '前日' : diff === 1 ? '翌日' : Math.abs(diff) + '日' + (diff < 0 ? '前' : '後')}</span>}
            <time dateTime={clock.text}>{clock.text}</time>
            <ChevronRight size={16} className="mono-world-city-arrow" />
          </button>
          <button type="button" className="mono-world-icon mono-world-remove" aria-label={city.name + 'を削除'}
            onClick={() => remove(city)}><X size={16} /></button>
        </li>;
      })}
    </ul> : <p className="mono-world-empty">登録した都市はありません。</p>}
    {search && <CitySearch current={ids} onClose={() => setSearch(false)} onAdd={add} />}
  </section>;
}
