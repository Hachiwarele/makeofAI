import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent, PointerEvent as ReactPointerEvent, RefObject } from 'react';
import { ArrowRight, Circle, Copy, Dice5, Hash, NotebookPen, Plus, RotateCw, Trash2 } from 'lucide-react';
import { copyText, notify, playSound, primeAudio, saveToolNote, useStored } from '../state';
import {
  blend, dampedFlight, drawIntegers, IDENTITY, matrix3d, MAX_DRAW, MAX_HISTORY, MAX_LABEL,
  MAX_OPTIONS, MAX_WEIGHT, normalizeAngle, poseForCoin, poseForFace, randomBelow, readInteger,
  rotation, times, weightedChoice, wheelLabel, wheelSector, wheelSlices, wheelStop,
} from './chance-model';
import type { ChanceMode, DrawEntry, Option, Quaternion, Slice, Vector3 } from './chance-model';
import './chance.css';

const modes = [
  { id: 'dice', label: 'サイコロ', Icon: Dice5, control: '転がす' },
  { id: 'coin', label: 'コイン', Icon: Circle, control: 'コインを投げる' },
  { id: 'wheel', label: 'ルーレット', Icon: RotateCw, control: 'ルーレットを回す' },
  { id: 'number', label: '乱数', Icon: Hash, control: '乱数を生成' },
] as const;
const defaults: Option[] = [
  { id: 'walk', label: '散歩する', weight: 1 },
  { id: 'read', label: '本を読む', weight: 1 },
  { id: 'coffee', label: 'コーヒーを淹れる', weight: 1 },
  { id: 'tidy', label: '机を片付ける', weight: 1 },
];
const emptyHistory: DrawEntry[] = [];
const pips = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const cubeTransforms = ['', '', 'rotateY(90deg)', 'rotateX(90deg)', 'rotateX(-90deg)', 'rotateY(-90deg)', 'rotateY(180deg)'];
const id = () => Array.from(crypto.getRandomValues(new Uint32Array(3)), (word) => word.toString(36)).join('-');
const cameraPose = times(rotation([1, 0, 0], -.23), rotation([0, 1, 0], .4));
const defaultAxis: Vector3 = [1, .66, .24];
const resultTime = new Intl.DateTimeFormat('ja-JP', { hour: '2-digit', minute: '2-digit', hour12: false });

function Dice() {
  return <div className="chance-die" aria-hidden="true">
    {cubeTransforms.slice(1).map((transform, index) => (
      <div key={index} className="chance-die-face" style={{ transform: `${transform} translateZ(var(--chance-die-half))` }}>
        {Array.from({ length: 9 }, (_, dot) => (
          <i key={dot} className={pips[index + 1].includes(dot) ? 'chance-pip' : undefined} />
        ))}
      </div>
    ))}
  </div>;
}

function Coin() {
  return <div className="chance-coin" aria-hidden="true">
    {Array.from({ length: 8 }, (_, layer) => (
      <div className="chance-coin-edge" key={layer} style={{ transform: `translateZ(${(layer - 3.5) * 1.1}px)` }} />
    ))}
    {['表', '裏'].map((face, index) => (
      <div className={'chance-coin-face chance-coin-face-' + index} key={face}>
        <div className="chance-coin-ring" />
        <span className="chance-coin-mark">
          {index === 0 ? <svg viewBox="0 0 48 48" fill="none">
            <path d="M9 35V13l15 12 15-12v22M17 34V24m14 10V24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" />
          </svg> : <svg viewBox="0 0 48 48" fill="none">
            <circle cx="24" cy="24" r="14" stroke="currentColor" strokeWidth="2" />
            <path d="m24 13 3.8 7.2 8.2 1.2-6 5.8 1.4 8.2-7.4-3.8-7.4 3.8 1.4-8.2-6-5.8 8.2-1.2z" fill="currentColor" />
          </svg>}
        </span>
        <span className="chance-coin-label">{face}</span>
      </div>
    ))}
  </div>;
}

function Wheel({ slices, wheelRef, angle }: { slices: Slice[]; wheelRef: RefObject<SVGGElement | null>; angle: number }) {
  return <svg className="chance-roulette" viewBox="-154 -154 308 308" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="mono-wheel-falloff">
        <stop stopColor="#171916" stopOpacity=".33" />
        <stop offset=".58" stopColor="#171916" stopOpacity=".06" />
        <stop offset="1" stopColor="#0e0e0b" stopOpacity=".28" />
      </radialGradient>
    </defs>
    <circle className="chance-wheel-outer" r="140" />
    <circle className="chance-wheel-ticks" r="133" pathLength="360" />
    <g ref={wheelRef} style={{ transform: `rotate(${angle}deg)` }}>
      {slices.length <= 1 ? <circle className="chance-wheel-empty" r="126" /> :
        slices.map((slice, index) => (
          <path key={slice.id} className="chance-wheel-sector" data-tone={index % 6}
            d={wheelSector(slice.start, slice.end, 126)} />
        ))}
      <circle r="125" fill="url(#mono-wheel-falloff)" />
      <circle className="chance-wheel-inset" r="103" />
      {slices.map((slice, index) => {
        const [x, y] = wheelLabel(slice, 89);
        return <text className="chance-wheel-number" key={slice.id} x={x} y={y} dy=".35em" textAnchor="middle">
          {index + 1}
        </text>;
      })}
    </g>
    <circle className="chance-wheel-hub" r="24" />
    <circle className="chance-wheel-hub-inner" r="18" />
    <path className="chance-wheel-axis" d="M-6 0H6M0-6V6" />
    <path className="chance-wheel-needle" d="M-7 -150H7L0 -121Z" />
  </svg>;
}

export default function Random() {
  const [mode, setMode] = useState<ChanceMode>('dice');
  const [casting, setCasting] = useState(false);
  const [choices, setChoices] = useStored<Option[]>('chance-choices', defaults);
  const [history, setHistory] = useStored<DrawEntry[]>('chance-history', emptyHistory);
  const [result, setResult] = useState<Partial<Record<ChanceMode, string>>>({});
  const [min, setMin] = useState('1');
  const [max, setMax] = useState('100');
  const [quantity, setQuantity] = useState('1');
  const [distinct, setDistinct] = useState(true);
  const [error, setError] = useState('');
  const animationRef = useRef(0);
  const angleRef = useRef(0);
  const wheelRef = useRef<SVGGElement>(null);
  const wheelDrawSlices = useRef<Slice[] | null>(null);
  const modelRef = useRef<HTMLDivElement>(null);
  const flightRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const pose = useRef({ dice: IDENTITY, coin: IDENTITY });
  const gesture = useRef<{ id: number; x: number; y: number } | null>(null);
  const direction = useRef<Vector3>(defaultAxis);
  const optionFields = useRef(new Map<string, HTMLInputElement>());
  const addButton = useRef<HTMLButtonElement>(null);
  const optionFocus = useRef<string | null>(null);

  const active = modes.find((item) => item.id === mode)!;
  const slices = wheelSlices(choices);
  const drawnSlices = wheelDrawSlices.current ?? slices;
  const isObject = mode === 'dice' || mode === 'coin';
  const output = result[mode];
  const ready = mode !== 'wheel' || slices.length >= 2;

  useEffect(() => () => cancelAnimationFrame(animationRef.current), []);
  useLayoutEffect(() => {
    if (optionFocus.current === null) return;
    const nextField = optionFocus.current === 'add' ? addButton.current : optionFields.current.get(optionFocus.current);
    nextField?.focus();
    optionFocus.current = null;
  }, [choices]);

  function showResult(text: string) {
    const entry: DrawEntry = { id: id(), mode, text, createdAt: Date.now() };
    setResult((previous) => ({ ...previous, [mode]: text }));
    setHistory((previous) => [entry, ...previous].slice(0, MAX_HISTORY));
    playSound('draw');
  }

  function animate(duration: number, step: (progress: number) => void, finish: () => void) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      step(1);
      finish();
      return;
    }
    setCasting(true);
    const start = performance.now();
    function frame(now: number) {
      const progress = Math.max(0, Math.min(1, (now - start) / duration));
      step(progress);
      if (progress === 1) {
        animationRef.current = 0;
        setCasting(false);
        finish();
      } else {
        animationRef.current = requestAnimationFrame(frame);
      }
    }
    animationRef.current = requestAnimationFrame(frame);
  }

  function paintObject(quaternion: Quaternion, lift = 0, drift = 0) {
    if (modelRef.current) modelRef.current.style.transform = matrix3d(times(cameraPose, quaternion));
    flightRef.current?.style.setProperty('--throw-lift', `${lift}px`);
    flightRef.current?.style.setProperty('--throw-drift', `${drift}px`);
    shadowRef.current?.style.setProperty('--throw-shadow', String(1 + lift / 220));
  }

  function throwObject(kind: 'dice' | 'coin') {
    const selected = kind === 'dice' ? randomBelow(6) + 1 : randomBelow(2);
    const final = kind === 'dice' ? poseForFace(selected) : poseForCoin(selected);
    const initial = pose.current[kind];
    const axis = direction.current;
    direction.current = defaultAxis;
    const turns = (kind === 'dice' ? 2 : 4) + randomBelow(2);
    const height = kind === 'dice' ? 76 : 94;
    animate(kind === 'dice' ? 1120 : 1320, (progress) => {
      const brake = 1 - (1 - progress) ** 2.55;
      const turn = rotation(axis, Math.PI * 2 * turns * brake);
      const orientation = times(blend(initial, final, brake), turn);
      const glide = Math.sin(Math.PI * progress) * axis[1] * 20;
      paintObject(progress === 1 ? final : orientation, dampedFlight(progress, height), glide);
    }, () => {
      pose.current[kind] = final;
      showResult(kind === 'dice' ? String(selected) : selected === 0 ? '表' : '裏');
    });
  }

  function spinWheel() {
    wheelDrawSlices.current = slices;
    const winner = weightedChoice(slices);
    const start = angleRef.current;
    const end = wheelStop(start, winner, randomBelow(101) / 200 - .25);
    animate(1920, (progress) => {
      const turn = start + (end - start) * (1 - (1 - progress) ** 3.2);
      if (wheelRef.current) wheelRef.current.style.transform = `rotate(${turn}deg)`;
    }, () => {
      angleRef.current = normalizeAngle(end);
      if (wheelRef.current) wheelRef.current.style.transform = `rotate(${angleRef.current}deg)`;
      showResult(winner.label);
    });
  }

  function generate() {
    const lower = readInteger(min);
    const upper = readInteger(max);
    const count = readInteger(quantity);
    if (lower === null || upper === null || lower > upper) {
      setError('−10億〜10億の整数を、下限から上限の順に入力してください。');
      return;
    }
    if (count === null || count < 1 || count > MAX_DRAW) {
      setError('生成する個数は1〜12にしてください。');
      return;
    }
    if (distinct && count > upper - lower + 1) {
      setError('重複なしで生成できる個数が範囲を超えています。');
      return;
    }
    const numbers = drawIntegers(lower, upper, count, distinct);
    animate(250, () => {}, () => showResult(numbers.join('、')));
  }

  function draw() {
    if (casting || animationRef.current || !ready) return;
    setError('');
    void primeAudio();
    if (mode === 'dice' || mode === 'coin') throwObject(mode);
    else if (mode === 'wheel') spinWheel();
    else generate();
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    draw();
  }

  function startGesture(event: ReactPointerEvent) {
    if (!isObject || event.button !== 0 || casting) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function moveGesture(event: ReactPointerEvent) {
    if (!gesture.current || gesture.current.id !== event.pointerId || !isObject) return;
    const x = event.clientX - gesture.current.x;
    const y = event.clientY - gesture.current.y;
    const turn = times(
      rotation([0, 1, 0], Math.max(-.5, Math.min(.5, x / 190))),
      rotation([1, 0, 0], Math.max(-.45, Math.min(.45, -y / 190))),
    );
    paintObject(times(turn, pose.current[mode]), Math.min(6, Math.hypot(x, y) * .07) * -1);
  }

  function finishGesture(event: ReactPointerEvent, cancelled = false) {
    if (!gesture.current || gesture.current.id !== event.pointerId || !isObject) return;
    const x = event.clientX - gesture.current.x;
    const y = event.clientY - gesture.current.y;
    if (!cancelled && Math.hypot(x, y) > 12) direction.current = [-y / 45, x / 45, .36];
    gesture.current = null;
    paintObject(pose.current[mode]);
  }

  function changeChoices(updater: (previous: Option[]) => Option[]) {
    if (casting || animationRef.current) return;
    wheelDrawSlices.current = null;
    angleRef.current = 0;
    setChoices(updater);
    setResult((previous) => ({ ...previous, wheel: undefined }));
  }

  function changeMode(next: ChanceMode) {
    setMode(next);
    setError('');
    direction.current = defaultAxis;
  }

  function addChoice() {
    const newChoice = id();
    optionFocus.current = newChoice;
    changeChoices((list) => list.length >= MAX_OPTIONS ? list : [...list, { id: newChoice, label: '', weight: 1 }]);
  }

  function deleteChoice(index: number) {
    const selected = choices[index].id;
    optionFocus.current = choices[index + 1]?.id ?? choices[index - 1]?.id ?? 'add';
    changeChoices((list) => list.filter((option) => option.id !== selected));
  }

  async function copyResult() {
    if (!output) return;
    const copied = await copyText(output);
    notify(copied ? '結果をコピーしました' : 'クリップボードにコピーできませんでした');
  }

  function noteResult() {
    if (output) void saveToolNote(active.label + 'の結果', output);
  }

  return (
    <section className="app-view chance-app" aria-labelledby="chance-title">
      <header className="chance-header">
        <h1 className="app-title" id="chance-title">ランダム</h1>
        <div className="chance-modes" role="group" aria-label="ランダムツール">
          {modes.map(({ id, label, Icon }) => (
            <button key={id} type="button" className="chance-mode" aria-pressed={mode === id}
              disabled={casting && mode !== id} onClick={() => changeMode(id)}>
              <Icon size={17} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
        </div>
      </header>
      <div className="chance-layout">
        <div className="chance-stage" data-mode={mode} data-casting={casting} aria-busy={casting}>
          <div className="chance-stage-grid" aria-hidden="true">
            <i /><i /><i /><i />
          </div>
          <div className="chance-stage-label">
            <span>{active.label}</span>
            {mode === 'dice' && <span>D6</span>}
            {mode === 'coin' && <span>50 / 50</span>}
            {mode === 'wheel' && <span>{drawnSlices.length} 選択肢</span>}
          </div>
          {mode === 'number' ? (
            <div className={'chance-number-field' + (output?.includes('、') ? ' is-list' : '')}
              aria-hidden="true">
              {output ? output.split('、').map((value, index) => <span key={`${value}-${index}`}>{value}</span>) : <Hash size={86} strokeWidth={.8} />}
            </div>
          ) : (
            <button className="chance-stage-action" type="button" onClick={draw} disabled={casting || !ready}
              aria-label={'ステージで' + active.control} key={mode} onPointerDown={startGesture} onPointerMove={moveGesture}
              onPointerUp={finishGesture} onPointerCancel={(event) => finishGesture(event, true)}>
              {isObject ? <>
                <div ref={shadowRef} className="chance-object-shadow" aria-hidden="true" />
                <div ref={flightRef} className="chance-object-flight">
                  <div className="chance-object-pose" ref={modelRef} style={{ transform: matrix3d(times(cameraPose, pose.current[mode])) }}>
                    {mode === 'dice' ? <Dice /> : <Coin />}
                  </div>
                </div>
              </> : <Wheel slices={drawnSlices} wheelRef={wheelRef} angle={angleRef.current} />}
            </button>
          )}
        </div>

        <div className="chance-control">
          <div className="chance-result">
            <span className="chance-section-label">抽選結果</span>
            <output className={`chance-result-readout mode-${mode}`} aria-live="polite" aria-atomic="true">
              {casting ? '抽選中' : output ?? '—'}
            </output>
            <div className="chance-result-actions">
              <button className="chance-small-action" type="button" disabled={!output || casting} onClick={copyResult}><Copy size={16} aria-hidden="true" />コピー</button>
              <button className="chance-small-action" type="button" disabled={!output || casting} onClick={noteResult}><NotebookPen size={16} aria-hidden="true" />メモに保存</button>
            </div>
          </div>

          <form className="chance-draw-form" onSubmit={onSubmit}>
            {mode === 'number' && <>
              <div className="chance-number-settings">
                <label>下限<input type="text" inputMode="decimal" maxLength={15} aria-describedby={error ? "chance-error" : undefined} value={min} disabled={casting} onChange={(event) => setMin(event.target.value)} /></label>
                <label>上限<input type="text" inputMode="decimal" maxLength={15} aria-describedby={error ? "chance-error" : undefined} value={max} disabled={casting} onChange={(event) => setMax(event.target.value)} /></label>
                <label>個数<input type="text" inputMode="numeric" maxLength={4} aria-describedby={error ? "chance-error" : undefined} value={quantity} disabled={casting} onChange={(event) => setQuantity(event.target.value)} /></label>
              </div>
              <label className="chance-checkbox"><input type="checkbox" checked={distinct} disabled={casting} onChange={(event) => setDistinct(event.target.checked)} />重複なし</label>
              {error && <p id="chance-error" className="chance-error" role="alert">{error}</p>}
            </>}
            <button className="btn primary chance-commit" type="submit" disabled={casting || !ready}>
              <active.Icon size={18} aria-hidden="true" />{active.control}<ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>

          {mode === 'wheel' && (
            <div className="chance-choices">
              <div className="chance-choices-header">
                <h2>選択肢</h2>
                <span>重み</span>
              </div>
              <ul className="chance-choices-list">
                {choices.map((option, index) => {
                  const legendIndex = slices.findIndex((slice) => slice.id === option.id);
                  return <li className="chance-choice" key={option.id}>
                    <span className="chance-choice-index" data-tone={legendIndex % 6} aria-hidden="true">{legendIndex < 0 ? '·' : legendIndex + 1}</span>
                    <input ref={(field) => {
                      if (field) optionFields.current.set(option.id, field);
                      else optionFields.current.delete(option.id);
                    }} aria-label={`選択肢 ${index + 1}`} value={option.label} maxLength={MAX_LABEL} disabled={casting}
                      placeholder="選択肢を入力" onChange={(event) => {
                        const label = event.target.value;
                        changeChoices((list) => list.map((item) => item.id === option.id ? { ...item, label } : item));
                      }} />
                    <select aria-label={`選択肢 ${index + 1} の重み`} value={option.weight} disabled={casting}
                      onChange={(event) => {
                        const weight = Number(event.target.value);
                        changeChoices((list) => list.map((item) => item.id === option.id ? { ...item, weight } : item));
                      }}>
                      {Array.from({ length: MAX_WEIGHT }, (_, n) => <option key={n} value={n + 1}>{n + 1}</option>)}
                    </select>
                    <button type="button" className="chance-remove" aria-label={`選択肢 ${index + 1} を削除`} disabled={casting}
                      onClick={() => deleteChoice(index)}><Trash2 size={15} aria-hidden="true" /></button>
                  </li>;
                })}
              </ul>
              <button className="chance-small-action chance-choice-add" type="button" disabled={casting || choices.length >= MAX_OPTIONS}
                onClick={addChoice} ref={addButton}>
                <Plus size={16} aria-hidden="true" />選択肢を追加
              </button>
              {!ready && <p className="chance-hint">選択肢を2つ以上入力してください。</p>}
            </div>
          )}
        </div>
      </div>
      {history.length > 0 && <section className="chance-history" aria-labelledby="chance-history-heading">
        <h2 id="chance-history-heading">抽選履歴</h2>
        <ol>{history.map((entry) => (
          <li key={entry.id}><span>{modes.find(({ id }) => id === entry.mode)?.label ?? '抽選'}</span>
            <b>{entry.text}</b><time dateTime={new Date(entry.createdAt).toISOString()}>{resultTime.format(entry.createdAt)}</time></li>
        ))}</ol>
      </section>}
    </section>
  );
}
