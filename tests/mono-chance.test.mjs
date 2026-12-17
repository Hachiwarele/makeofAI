import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  drawIntegers, readInteger, randomBelow, wheelSlices, weightedChoice, wheelStop, normalizeAngle,
  dampedFlight, poseForFace, rotation, times, IDENTITY, validateChanceChoices, validateChanceHistory,
} from '../src/apps/chance-model.ts';

test('crypto reduction rejects incomplete buckets and returns the remainder of the next word', () => {
  const words = [2 ** 32 - 1, 43];
  assert.equal(randomBelow(6, () => words.shift()), 1);
  assert.equal(words.length, 0);
  assert.throws(() => randomBelow(0), RangeError);
});

test('integer draws support negatives and avoid duplicate values by sampling without replacement', () => {
  assert.equal(readInteger('−１２'), -12);
  assert.equal(readInteger('1e4'), null);
  assert.equal(readInteger('1000000001'), null);
  assert.equal(readInteger(''), null);
  assert.deepEqual(drawIntegers(-2, 2, 5, true, () => 0), [-2, 2, 1, 0, -1]);
  assert.deepEqual(drawIntegers(8, 9, 3, false, () => 1), [9, 9, 9]);
  assert.throws(() => drawIntegers(1, 2, 3, true), RangeError);
});

test('weighted slices and final wheel angle always place the selected option under the needle', () => {
  const slices = wheelSlices([
    { id: 'a', label: ' A ', weight: 1 }, { id: 'b', label: 'B', weight: 7 },
    { id: 'x', label: '  ', weight: 5 }, { id: 'c', label: 'C', weight: 2 },
  ]);
  assert.deepEqual(slices.map(({ label, start, end }) => [label, start, end]),
    [['A', 0, 36], ['B', 36, 288], ['C', 288, 360]]);
  assert.deepEqual([0, 1, 7, 8, 9].map((value) => weightedChoice(slices, () => value).id),
    ['a', 'b', 'b', 'c', 'c']);
  for (const winner of slices) {
    for (const previous of [0, 150, 532, 10000]) {
      for (const jitter of [-1, 0, 1]) {
        const end = wheelStop(previous, winner, jitter);
        const angle = normalizeAngle(-end);
        assert.ok(end >= previous + 4 * 360);
        assert.ok(angle > winner.start && angle < winner.end, winner.id + ' at ' + angle);
      }
    }
  }
});

test('each die pose aligns with its own face and bounce decays onto the same floor', () => {
  const faces = [
    IDENTITY, rotation([0, 1, 0], Math.PI / 2), rotation([1, 0, 0], Math.PI / 2),
    rotation([1, 0, 0], -Math.PI / 2), rotation([0, 1, 0], -Math.PI / 2), rotation([0, 1, 0], Math.PI),
  ];
  faces.forEach((face, index) => {
    const aligned = times(poseForFace(index + 1), face);
    assert.ok(Math.hypot(...aligned.slice(0, 3)) < 1e-10);
    assert.ok(Math.abs(aligned[3]) > 1 - 1e-10);
  });
  assert.equal(dampedFlight(0, 100) + 0, 0);
  assert.equal(dampedFlight(.56, 100) + 0, 0);
  assert.equal(dampedFlight(1, 100), 0);
  assert.ok(dampedFlight(.28, 100) < dampedFlight(.69, 100));
});

test('random tool backup validators reject unknown modes, invalid dates and unsafe option lengths', () => {
  assert.equal(validateChanceChoices([{ id: 'o-1', label: '夕食', weight: 10 }]), true);
  assert.equal(validateChanceChoices([{ id: 'o-1', label: '夕食', weight: 11 }]), false);
  assert.equal(validateChanceChoices([{ id: 'o-1', label: 'a'.repeat(33), weight: 1 }]), false);
  assert.equal(validateChanceHistory([{ id: 'e-1', mode: 'dice', text: '3', createdAt: 1 }]), true);
  assert.equal(validateChanceHistory([{ id: 'e-1', mode: 'fake', text: '3', createdAt: 1 }]), false);
});
