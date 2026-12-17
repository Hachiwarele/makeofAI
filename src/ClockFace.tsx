import { useEffect, useId, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';

const ticks = Array.from({ length: 120 }, (_, index) => ({
  angle: index * 3, major: index % 10 === 0, minute: index % 2 === 0,
}));
const numerals = ['12', '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'];
const toTwo = (value: number) => String(value).padStart(2, '0');
const fullDate = new Intl.DateTimeFormat('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' });

function useClock() {
  const [time, setTime] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      clearTimeout(timer);
      if (document.hidden) return;
      setTime(new Date());
      timer = setTimeout(tick, 1003 - Date.now() % 1000);
    }
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return time;
}

function Analogue({ time }: { time: Date }) {
  const svg = useRef<SVGSVGElement>(null);
  const second = useRef<SVGGElement>(null);
  const svgId = useId().replace(/[^A-Za-z0-9_-]/g, '');
  const name = (name: string) => 'mono-' + svgId + '-' + name;
  const paint = (gradient: string) => 'url(#' + name(gradient) + ')';

  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let visible = true;
    function sweep() {
      const date = new Date();
      second.current?.setAttribute('transform', 'rotate(' + ((date.getSeconds() + date.getMilliseconds() / 1000) * 6) + ', 200, 200)');
      frame = requestAnimationFrame(sweep);
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden && !reduce.matches) frame = requestAnimationFrame(sweep);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    if (svg.current) observer.observe(svg.current);
    reduce.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      reduce.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  const minute = (time.getMinutes() + time.getSeconds() / 60) * 6;
  const hour = (time.getHours() % 12 + time.getMinutes() / 60) * 30;
  return (
    <svg ref={svg} className="mono-dial" viewBox="0 0 400 400" aria-hidden="true">
      <defs>
        <linearGradient id={name('metal')} x1="0" y1="0" x2=".83" y2="1">
          <stop offset="0" stopColor="#66696e" />
          <stop offset=".31" stopColor="#202225" />
          <stop offset=".57" stopColor="#2d3034" />
          <stop offset=".72" stopColor="#111214" />
          <stop offset="1" stopColor="#515359" />
        </linearGradient>
        <linearGradient id={name('bevel')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1b1c20" />
          <stop offset=".52" stopColor="#555860" />
          <stop offset=".65" stopColor="#0a0b0d" />
          <stop offset="1" stopColor="#3c3e45" />
        </linearGradient>
        <radialGradient id={name('face')} cx=".35" cy=".28" r=".79">
          <stop offset="0" stopColor="#2c2e33" />
          <stop offset=".55" stopColor="#1c1f23" />
          <stop offset="1" stopColor="#111316" />
        </radialGradient>
        <linearGradient id={name('glass')} x1="0" y1="0" x2=".6" y2=".9">
          <stop offset="0" stopColor="#fff" stopOpacity=".095" />
          <stop offset=".49" stopColor="#fff" stopOpacity=".012" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="200" cy="201" r="194" fill="#090a0c" opacity=".6" />
      <circle cx="200" cy="200" r="191.5" fill={paint('metal')} stroke="#818488" strokeOpacity=".5" />
      <circle cx="200" cy="200" r="186.5" fill="none" stroke="#111317" />
      <circle cx="200" cy="200" r="183" fill="none" stroke="#81838a" strokeOpacity=".34" />
      <circle cx="200" cy="200" r="180" fill={paint('bevel')} stroke="#121417" />
      <circle cx="200" cy="200" r="176" fill="none" stroke="#858b93" strokeOpacity=".26" />
      <circle cx="200" cy="200" r="172" fill={paint('face')} stroke="#080a0c" strokeWidth="2" />
      <circle cx="200" cy="200" r="167" fill="none" stroke="#a7adb6" strokeOpacity=".18" />
      {Array.from({ length: 32 }, (_, index) =>
        <circle key={index} cx="200" cy="200" r={62 + index * 2.87} fill="none" stroke="#abb0b7"
          strokeWidth=".46" strokeOpacity={index % 4 === 0 ? .105 : .055} />)}
      <circle cx="200" cy="200" r="153.5" fill="none" stroke="#959ca5" strokeOpacity=".14" />
      {ticks.map(({ angle, major, minute }) =>
        <line key={angle} x1="200" x2="200" y1="38" y2={major ? 54 : minute ? 46 : 41}
          transform={'rotate(' + angle + ', 200, 200)'} stroke={angle === 0 ? 'var(--dial-orange)' : '#f0f0f2'}
          strokeOpacity={major ? .9 : minute ? .43 : .17} strokeWidth={major ? 2.5 : 1} />)}
      {numerals.map((label, index) => {
        const angle = index * Math.PI / 6;
        return <text key={label} x={200 + Math.sin(angle) * 126} y={200 - Math.cos(angle) * 126}
          textAnchor="middle" dy=".37em" className={index % 3 === 0 ? 'dial-number cardinal' : 'dial-number'}>{label}</text>;
      })}
      <text x="200" y="143" textAnchor="middle" className="dial-signature">MONO</text>
      <path d="M169 270H231" stroke="#9399a2" strokeOpacity=".16" />
      <rect x="185" y="278" width="30" height="22" rx="2" fill="#121417" stroke="#62676f" strokeOpacity=".56" />
      <text x="200" y="289" dy=".36em" textAnchor="middle" className="dial-day">{toTwo(time.getDate())}</text>
      <circle cx="200" cy="200" r="171" fill={paint('glass')} />
      <g transform={'rotate(' + hour + ', 200, 200)'}>
        <path d="M197 225 195 188 196 111 200 103 204 111 205 188 203 225Z" fill="#000" opacity=".38" transform="translate(1.5 2.5)" />
        <path d="M197 223 195 187 196 111 200 103 204 111 205 187 203 223Z" fill="#e1dfd8" />
        <path d="M200 114V174" stroke="#7b7b78" strokeWidth="1" />
      </g>
      <g transform={'rotate(' + minute + ', 200, 200)'}>
        <path d="M198 225 196.3 182 198 66 200 62 202 66 203.7 182 202 225Z" fill="#000" opacity=".3" transform="translate(1.5 2.2)" />
        <path d="M198 223 196.3 181 198 66 200 62 202 66 203.7 181 202 223Z" fill="#f6f3ea" />
      </g>
      <g ref={second} transform={'rotate(' + time.getSeconds() * 6 + ', 200, 200)'}>
        <path d="M200 50V234" stroke="var(--dial-orange)" strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="200" cy="235" r="5.5" fill="#26282b" stroke="var(--dial-orange)" strokeWidth="2" />
      </g>
      <circle cx="200" cy="200" r="6.7" fill="#1b1c20" stroke="#888c91" strokeWidth="1.1" />
      <circle cx="200" cy="200" r="3.25" fill="var(--dial-orange)" />
    </svg>
  );
}

export function Instrument({ openWorld }: { openWorld: () => void }) {
  const time = useClock();
  const offset = -time.getTimezoneOffset();
  const zone = 'UTC' + (offset >= 0 ? '+' : '−') + toTwo(Math.floor(Math.abs(offset) / 60)) + ':' + toTwo(Math.abs(offset) % 60);
  return (
    <section className="instrument" aria-label="ローカル時刻" onPointerMove={(event) => {
      if (event.pointerType !== 'mouse') return;
      const rect = event.currentTarget.getBoundingClientRect();
      event.currentTarget.style.setProperty('--light-x', ((event.clientX - rect.left) / rect.width * 100).toFixed(1) + '%');
      event.currentTarget.style.setProperty('--light-y', ((event.clientY - rect.top) / rect.height * 100).toFixed(1) + '%');
    }}>
      <div className="instrument-lines" aria-hidden="true" />
      <div className="instrument-info">
        <div className="instrument-label"><span className="signal-dot" aria-hidden="true" />ローカル時刻</div>
        <time dateTime={time.toISOString()} className="instrument-time" aria-label={toTwo(time.getHours()) + '時' + toTwo(time.getMinutes()) + '分'}>
          <span>{toTwo(time.getHours())}<span className="instrument-colon">:</span>{toTwo(time.getMinutes())}</span>
          <small>{toTwo(time.getSeconds())}</small>
        </time>
        <div className="instrument-date"><span>{fullDate.format(time)}</span><span className="instrument-zone">{zone}</span></div>
        <button className="instrument-link" type="button" onClick={openWorld}>世界時計<ArrowUpRight size={16} /></button>
      </div>
      <div className="instrument-assembly"><Analogue time={time} /></div>
    </section>
  );
}
