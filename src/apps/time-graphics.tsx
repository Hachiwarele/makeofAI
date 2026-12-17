import type { ReactNode } from 'react';

const center = 180;
const circle = Math.PI * 2;

function point(turns: number, radius: number): [number, number] {
  const angle = turns * circle - Math.PI / 2;
  return [center + Math.cos(angle) * radius, center + Math.sin(angle) * radius];
}

const ticks = Array.from({ length: 120 }, (_, index) => {
  const turns = index / 120;
  const major = index % 10 === 0;
  const [x1, y1] = point(turns, 154);
  const [x2, y2] = point(turns, major ? 144 : index % 2 === 0 ? 148 : 151);
  return <line key={index} className={major ? 'time-tick time-tick-major' : 'time-tick'}
    x1={x1} y1={y1} x2={x2} y2={y2} />;
});

interface DialPlateProps {
  progress: number;
  labels: readonly string[];
  kind: 'timer' | 'stopwatch';
  subturn?: number;
  editable?: boolean;
  children: ReactNode;
}

export function DialPlate({ progress, labels, kind, subturn = 0, editable, children }: DialPlateProps) {
  const hand = progress * 360;
  return <div className={`time-plate time-plate-${kind}${editable ? ' time-plate-editable' : ''}`}>
    <svg className="time-dial-art" viewBox="0 0 360 360" aria-hidden="true" focusable="false">
      <circle className="time-bezel-rim" cx={center} cy={center} r="177" />
      <circle className="time-bezel-groove" cx={center} cy={center} r="173" />
      <circle className="time-dial-race" cx={center} cy={center} r="166" />
      <circle className="time-dial-inner" cx={center} cy={center} r="112" />
      {ticks}
      {labels.map((label, i) => {
        const [x, y] = point(i / labels.length, 127);
        return <text className={i === 0 ? 'time-mark time-mark-origin' : 'time-mark'} key={label} x={x} y={y}>{label}</text>;
      })}
      {kind === 'timer' ? <>
        <circle className="time-track-progress" cx={center} cy={center} r="166" pathLength="100"
          strokeDasharray={`${Math.max(0, Math.min(100, progress * 100))} 100`} transform="rotate(-90 180 180)" />
        {editable && <circle className="time-dial-knob" cx="180" cy="14" r="5.25" style={{ transform: `rotate(${hand}deg)` }} />}
      </> : <>
        <g className="time-subdial">
          <circle cx={center} cy="121" r="27" />
          {[0, 1, 2, 3].map((i) => <line key={i} x1="180" x2="180" y1="95" y2="99" transform={`rotate(${i * 90} 180 121)`} />)}
          <line className="time-subhand" x1="180" y1="124" x2="180" y2="101" transform={`rotate(${subturn * 360} 180 121)`} />
          <circle className="time-subpin" cx="180" cy="121" r="2" />
        </g>
        <g className="time-needle" transform={`rotate(${hand} 180 180)`}>
          <path className="time-needle-counterweight" d="M177.5 194 182.5 194 183 214 177 214Z" />
          <path d="M178.7 184 180 29 181.3 184Z" />
        </g>
        <circle className="time-needle-pin" cx={center} cy={center} r="4.25" />
      </>}
    </svg>
    {children}
  </div>;
}
