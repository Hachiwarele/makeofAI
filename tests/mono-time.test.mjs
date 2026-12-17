import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_STOPWATCH, INITIAL_TIMERS, MAX_DURATION, completedTimers, createTimer, durationLabel,
  pauseTimer, resetTimer, resumeTimer, settleTimers, stopwatchElapsed, stopwatchReadout, timerPhase,
  timerReadout, timerRemaining, validStopwatchData, validTimerData,
} from '../src/apps/time-model.ts';

test('concurrent timers retain independent absolute deadlines through restoration', () => {
  const cooking = resumeTimer(createTimer('cooking', '料理', 60_000), 50_000);
  const meeting = resumeTimer(createTimer('meeting', '会議', 1_000), 80_500);
  const latest = JSON.parse(JSON.stringify({ timers: [cooking, meeting], presets: [] }));
  assert.equal(timerRemaining(latest.timers[0], 81_000), 29_000);
  assert.equal(timerRemaining(latest.timers[1], 81_000), 500);
  assert.equal(timerReadout(500), '00:01');
  assert.deepEqual(completedTimers(latest, 85_000).map(({ id }) => id), ['meeting']);
  const updated = settleTimers(latest, 123_000);
  assert.equal(timerPhase(updated.timers[0], 123_000), 'finished');
  assert.equal(timerPhase(updated.timers[1], 123_000), 'finished');
  assert.equal(settleTimers(updated, 138_000), updated);
});

test('pause and resume are accurate even within the same millisecond', () => {
  const initial = createTimer('tea', '紅茶', 30_000, 'chime');
  const running = resumeTimer(initial, 70_800);
  const instantaneousPause = pauseTimer(running, 70_800);
  assert.equal(timerPhase(instantaneousPause, 72_801), 'paused');
  assert.equal(timerRemaining(instantaneousPause, 72_800), 30_000);
  const partial = pauseTimer(running, 77_800);
  assert.equal(timerRemaining(partial, 80_000), 23_000);
  const restarted = resumeTimer(partial, 81_000);
  assert.equal(restarted.endsAt, 104_000);
  assert.equal(timerPhase(resetTimer(restarted), 102_000), 'ready');
  assert.equal(timerRemaining(restarted, 65_000), partial.remainingMs);
});

test('restored stopwatch keeps a subsecond running offset and lap order', () => {
  const restored = JSON.parse(JSON.stringify({ elapsedMs: 245.6, startedAt: 40_005.5, laps: [111, 171] }));
  assert.equal(validStopwatchData(restored), true);
  assert.deepEqual(stopwatchReadout(stopwatchElapsed(restored, 40_780.5)), { main: '00:01', hundredths: '02' });
  assert.deepEqual(stopwatchReadout(4_104_827), { main: '01:08:24', hundredths: '82' });
  assert.equal(stopwatchElapsed(restored, 39_000), 245.6);
  assert.equal(validStopwatchData({ ...restored, laps: [171, 111] }), false);
  assert.equal(validStopwatchData({ ...INITIAL_STOPWATCH, laps: [200] }), false);
});

test('invalid time data and out-of-range presets fail validation', () => {
  assert.equal(validTimerData(INITIAL_TIMERS), true);
  assert.equal(validTimerData({ timers: 'anything', presets: [] }), false);
  const [initial] = INITIAL_TIMERS.timers;
  assert.equal(validTimerData({ timers: [initial, initial], presets: [] }), false);
  assert.equal(validTimerData({ timers: [initial], presets: [{ ...initial, tone: 'injected' }] }), false);
  assert.equal(validTimerData({ timers: [{ ...initial, durationMs: MAX_DURATION + 1 }], presets: [] }), false);
  assert.equal(validTimerData({ timers: [{ ...initial, paused: 'false' }], presets: [] }), false);
  assert.equal(durationLabel(3_661_000), '1時間1分1秒');
});
