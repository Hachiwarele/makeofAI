import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_BACKUP, MAX_ITEMS, MAX_RECORDS, DataError, addDays, dateLabel, dueStatus,
  freshState, nextDue, parseBackup, recordHistory, sampleState, scheduled, todayAt,
  validDate, weekBounds,
} from '../app/model.js';

const today = '2026-12-16';
const seed = sampleState(today);
const base = seed.items[0];

test('calendar dates are strict and are taken from local clock fields', () => {
  assert.equal(todayAt(new Date(2026, 11, 16, 23, 59)), today);
  for (const value of ['2026-02-29', '2024-04-31', '2025-1-02', '2025-04-00', '1899-12-31', '2201-01-01', null]) {
    assert.equal(validDate(value), false, String(value));
  }
  assert.equal(validDate('2024-02-29'), true);
  assert.equal(addDays('2024-02-28', 2), '2024-03-01');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(dateLabel(today, 'weekday'), '12月16日（水）');
});

test('a recurrence starts from the latest actual completion, with month-end clamping', () => {
  assert.equal(nextDue({ ...base, firstDue: today, records: [] }), today);
  assert.equal(nextDue({ ...base, records: ['2024-01-31'] }), '2024-02-29');
  assert.equal(nextDue({ ...base, records: ['2025-01-01', '2025-01-31'] }), '2025-02-28');
  assert.equal(nextDue({ ...base, unit: 'days', interval: 14, records: ['2025-01-31'] }), '2025-02-14');
});

test('weeks run Monday through Sunday, and overdue tasks stay distinct', () => {
  assert.deepEqual(weekBounds(today), { start: '2026-12-14', end: '2026-12-20' });
  assert.deepEqual(weekBounds('2027-01-03'), { start: '2026-12-28', end: '2027-01-03' });
  assert.equal(scheduled(seed.items, today, { scope: 'overdue' }).length, 1);
  assert.equal(scheduled(seed.items, today, { scope: 'week' }).length, 2);
  assert.equal(scheduled(seed.items, today, { scope: 'later' }).length, 3);
  assert.equal(dueStatus(today, today).label, '今日まで');
  assert.equal(dueStatus('2026-12-15', today).label, '1日超過');
});

test('search normalizes kana, width and case and combines words with place', () => {
  assert.equal(scheduled(seed.items, today, { query: 'ふぃるたー Ａ' }).length, 0);
  assert.equal(scheduled(seed.items, today, { query: 'ふぃるたー シンク', place: 'kitchen' })[0].item.id, base.id);
  assert.equal(scheduled(seed.items, today, { query: 'ふぃるたー シンク', place: 'living' }).length, 0);
  assert.equal(recordHistory(seed.items)[0].date, '2026-12-07');
});

test('backup preserves data and safely extracts only known fields', () => {
  assert.deepEqual(parseBackup(JSON.stringify(freshState())), freshState());
  assert.deepEqual(parseBackup(JSON.stringify(seed)), seed);
  const raw = JSON.stringify(seed).replace('"id":"hood"', '"id":"hood","extra":"stray"');
  assert.deepEqual(parseBackup(raw), seed);
});

test('backup rejects malformed records, duplicates, unknown schema and oversized files', () => {
  for (const value of [
    '{invalid', 'null', '{"version":2,"items":[]}',
    JSON.stringify({ ...seed, items: [base, base] }),
    JSON.stringify({ ...seed, items: [{ ...base, firstDue: '2026-02-30' }] }),
    JSON.stringify({ ...seed, items: [{ ...base, place: 'constructor' }] }),
    JSON.stringify({ ...seed, items: [{ ...base, place: ['kitchen'] }] }),
    JSON.stringify({ ...seed, items: [{ ...base, interval: 25 }] }),
    JSON.stringify({ ...seed, items: [{ ...base, records: [today, today] }] }),
    JSON.stringify({ ...seed, items: [{ ...base, records: [today, '2026-01-01'] }] }),
    JSON.stringify({ ...seed, items: [{ ...base, records: Array(MAX_RECORDS + 1).fill(today) }] }),
    JSON.stringify({ ...seed, items: Array(MAX_ITEMS + 1).fill(base) }),
    'あ'.repeat(MAX_BACKUP / 3 + 1),
  ]) {
    assert.throws(() => parseBackup(value), DataError);
  }
});
