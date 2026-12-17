import { Circle, Flag, Pause, Play, RotateCcw, Timer as TimerIcon } from 'lucide-react';
import { notify, playSound, primeAudio, useStored } from '../state';
import { DialPlate } from './time-graphics';
import { useTimeSample } from './time-services';
import {
  INITIAL_STOPWATCH, MAX_LAPS, STOPWATCH_KEY, monotonicNow, stopwatchElapsed, stopwatchReadout, type StopwatchData,
} from './time-model';
import './time.css';

const seconds = ['60', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];
const precise = (duration: number) => {
  const { main, hundredths } = stopwatchReadout(duration);
  return main + '.' + hundredths;
};

function StopwatchFace({ watch }: { watch: StopwatchData }) {
  const running = watch.startedAt !== null;
  const now = useTimeSample(running, monotonicNow);
  const elapsed = stopwatchElapsed(watch, now);
  const display = stopwatchReadout(elapsed);
  return <div className="time-watch-scale">
    <DialPlate kind="stopwatch" labels={seconds} progress={(elapsed % 60_000) / 60_000}
        subturn={(elapsed % 1_800_000) / 1_800_000}>
      <div className="time-face">
        <span className={`time-face-mode${running ? ' is-live' : ''}`}><i />{running ? '計測中' : elapsed ? '停止中' : '待機中'}</span>
        <span className={`time-readout${elapsed >= 3_600_000 ? ' time-readout-wide' : ''}`}>
          {display.main}<span className="time-hundredths">.{display.hundredths}</span>
        </span>
      </div>
    </DialPlate>
  </div>;
}

function CurrentLap({ watch }: { watch: StopwatchData }) {
  const now = useTimeSample(watch.startedAt !== null, monotonicNow, 32);
  const elapsed = stopwatchElapsed(watch, now);
  return <section className="time-section time-live-lap">
    <span><Circle size={10} fill="currentColor" aria-hidden="true" /> 現在の区間</span>
    <strong>{precise(Math.max(0, elapsed - (watch.laps.at(-1) ?? 0)))}</strong>
  </section>;
}

export default function Stopwatch() {
  const [watch, setWatch] = useStored(STOPWATCH_KEY, INITIAL_STOPWATCH);
  const running = watch.startedAt !== null;
  const enabled = running || watch.elapsedMs > 0 || watch.laps.length > 0;
  const splits = watch.laps.map((lap, index) => lap - (watch.laps[index - 1] || 0));
  const fastest = Math.min(...splits);
  const slowest = Math.max(...splits);
  const comparable = splits.length > 1 && fastest < slowest;
  const lastLap = watch.laps.at(-1);

  const toggle = () => {
    primeAudio();
    playSound('tick');
    const time = monotonicNow();
    setWatch((old) => old.startedAt === null ? { ...old, startedAt: time } :
      { ...old, elapsedMs: stopwatchElapsed(old, time), startedAt: null });
  };

  const takeLap = () => {
    if (!running || watch.laps.length >= MAX_LAPS) return;
    const captured = monotonicNow();
    playSound('tick');
    setWatch((old) => {
      const lap = stopwatchElapsed(old, captured);
      if (old.startedAt === null || old.laps.length >= MAX_LAPS || lap <= (old.laps.at(-1) ?? 0)) return old;
      return { ...old, laps: [...old.laps, lap] };
    });
    if (watch.laps.length === MAX_LAPS - 1) notify('ラップの記録は200件までです');
  };

  return <div className="app-view time-app">
    <header className="time-heading">
      <div><p className="app-kicker" lang="en">TIMEKEEPING</p><h1 className="app-title">ストップウォッチ</h1></div>
      <span className={`time-precision${running ? ' is-live' : ''}`}><TimerIcon size={15} aria-hidden="true" />0.01秒表示</span>
    </header>

    <div className="time-console">
      <section className="time-main" aria-label="ストップウォッチの計測">
        <div className="time-stage"><StopwatchFace watch={watch} /></div>
        <div className="time-controls">
          <button type="button" className="btn time-minor-action" onClick={() => setWatch(INITIAL_STOPWATCH)} disabled={!enabled}>
            <RotateCcw size={18} aria-hidden="true" />リセット
          </button>
          <button type="button" className="btn primary time-primary-action" onClick={toggle}>
            {running ? <Pause size={19} aria-hidden="true" /> : <Play size={19} aria-hidden="true" />}
            {running ? '停止' : enabled ? '再開' : '開始'}
          </button>
          <button type="button" className="btn time-minor-action" onClick={takeLap} disabled={!running || watch.laps.length >= MAX_LAPS}>
            <Flag size={18} aria-hidden="true" />ラップ
          </button>
        </div>
      </section>

      <aside className="time-side" aria-label="ラップ計測">
        <section className="time-section">
          <header><h2>ラップ</h2><span className="time-section-count">{watch.laps.length}件</span></header>
          {watch.laps.length ? <>
            <table className="time-lap-table">
              <thead><tr><th scope="col">ラップ</th><th scope="col">区間</th><th scope="col">合計</th></tr></thead>
              <tbody>{watch.laps.map((lap, index) => {
                const split = splits[index];
                const difference = index > 0 ? split - splits[index - 1] : null;
                const best = comparable && split === fastest;
                const worst = comparable && split === slowest;
                return <tr key={index} className={best ? 'time-lap-best' : worst ? 'time-lap-worst' : undefined}>
                  <th scope="row">{String(index + 1).padStart(2, '0')}
                    {(best || worst) && <small>{best ? '最速' : '最遅'}</small>}
                  </th>
                  <td>{precise(split)}
                    {difference !== null && <small aria-label={'前のラップとの差 ' + (difference < 0 ? 'マイナス ' : 'プラス ') + precise(Math.abs(difference))}>
                      {difference < 0 ? '−' : '+'}{precise(Math.abs(difference))}
                    </small>}
                  </td>
                  <td>{precise(lap)}</td>
                </tr>;
              }).reverse()}</tbody>
            </table>
          </> : <div className="time-empty-laps">
            <Flag size={23} aria-hidden="true" /><p>ラップの記録はありません</p>
          </div>}
        </section>
        {(lastLap !== undefined || running) && <CurrentLap watch={watch} />}
      </aside>
    </div>
  </div>;
}
