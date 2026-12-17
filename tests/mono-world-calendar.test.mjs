import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calendarDateLabel, daysBetween, getTodayEvents, isCalendarState, localDateKey, occurrencesForRange,
  plusDays, plusMonths, validDate, weekStart,
} from '../src/apps/calendar-model.ts';
import { cityById, cityTime, findCities, isDaytime, isWorldState, offsetLabel, solarPosition } from '../src/apps/world-model.ts';

const event = (overrides = {}) => ({
  id: 'event-1', title: '予定', startDate: '2026-01-31', endDate: '2026-01-31',
  startTime: '09:00', endTime: '10:00', allDay: false, repeat: 'monthly', repeatUntil: '',
  color: 'orange', note: '', ...overrides,
});

test('calendar date keys reject invalid dates and handle leap years and month edges', () => {
  assert.equal(localDateKey(new Date(2026, 0, 31, 22)), '2026-01-31');
  assert.equal(validDate('2026-02-29'), false);
  assert.equal(validDate('2024-02-29'), true);
  assert.equal(plusMonths('2024-01-31', 1), '2024-02-29');
  assert.equal(plusMonths('2025-03-31', -1), '2025-02-28');
  assert.equal(weekStart('2026-02-01'), '2026-01-26');
  assert.equal(plusDays('2026-12-31', 1), '2027-01-01');
  assert.equal(daysBetween('2026-03-07', '2026-03-09'), 2);
  assert.equal(calendarDateLabel('2026-02-01'), '2月1日（日）');
});

test('monthly and yearly recurrence clamp at month end, retaining the initial anchor', () => {
  const rows = occurrencesForRange([event()], '2026-02-01', '2026-04-30');
  assert.deepEqual([...rows.keys()], ['2026-02-28', '2026-03-31', '2026-04-30']);
  const leap = event({ startDate: '2024-02-29', endDate: '2024-02-29', repeat: 'yearly' });
  assert.equal(getTodayEvents([leap], '2026-02-28').length, 1);
  assert.equal(getTodayEvents([leap], '2028-02-29').length, 1);
});

test('repeats end on an inclusive bound and overnight events cover only occupied calendar days', () => {
  const brief = event({ startDate: '2026-01-31', endDate: '2026-02-01', endTime: '00:00',
    repeat: 'weekly', repeatUntil: '2026-02-07' });
  const events = occurrencesForRange([brief], '2026-01-29', '2026-02-28');
  assert.deepEqual([...events.keys()], ['2026-01-31', '2026-02-07']);
  const allDay = { ...brief, allDay: true };
  assert.deepEqual([...occurrencesForRange([allDay], '2026-01-29', '2026-02-28').keys()],
    ['2026-01-31', '2026-02-01', '2026-02-07', '2026-02-08']);
});

test('calendar reserve schema handles invalid details, duplicate IDs, dates, times and colors', () => {
  assert.equal(isCalendarState([event()]), true);
  assert.equal(isCalendarState([event(), event()]), false);
  for (const overrides of [
    { title: '' }, { color: ['orange'] }, { repeat: 'unknown' }, { repeatUntil: '2026-01-30' },
    { startDate: '2026-02-30' }, { endTime: '03:00' }, { startTime: '24:00' }, { endDate: '2026-04-01' },
  ]) assert.equal(isCalendarState([event(overrides)]), false);
});

test('world city time honors midnight, half-hour offsets, and both sides of DST changes', () => {
  const winter = Date.parse('2026-01-01T15:00:00Z');
  assert.equal(cityTime(winter, 'Asia/Tokyo').text, '00:00');
  assert.equal(cityTime(winter, 'Asia/Kathmandu').offsetMinutes, 345);
  assert.equal(cityTime(winter, 'America/New_York').offsetMinutes, -300);
  assert.equal(cityTime(Date.parse('2026-07-01T12:00:00Z'), 'America/New_York').offsetMinutes, -240);
  assert.equal(cityTime(Date.parse('2026-03-08T06:59:00Z'), 'America/New_York').text, '01:59');
  assert.equal(cityTime(Date.parse('2026-03-08T07:00:00Z'), 'America/New_York').text, '03:00');
  assert.equal(offsetLabel(345, 'UTC'), 'UTC+05:45');
  assert.equal(offsetLabel(-570), '−9時間30分');
});

test('world solar geometry and city search remain independent of browser timezone', () => {
  const equinox = Date.parse('2026-03-20T12:00:00Z');
  const sun = solarPosition(equinox);
  assert.ok(Math.abs(sun.latitude) < .01);
  assert.ok(Math.abs(sun.longitude) < .05);
  assert.equal(isDaytime(cityById.get('london'), equinox), true);
  assert.equal(isDaytime(cityById.get('tokyo'), equinox), false);
  assert.deepEqual(findCities('ロンドン', []).map(({ id }) => id), ['london']);
  assert.equal(findCities('ろんどん', ['london']).length, 0);
  assert.equal(findCities('ｎｅｗ　ｙｏｒｋ', [])[0].id, 'new-york');
  assert.equal(isWorldState(['tokyo', 'london']), true);
  assert.equal(isWorldState(['tokyo', 'tokyo']), false);
  assert.equal(isWorldState(['not-a-city']), false);
});
