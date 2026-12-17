export const CALENDAR_KEY = 'calendar.events';
export const DATE_MIN = '1900-01-01';
export const DATE_MAX = '2200-12-31';
const dayMs = 86_400_000;

export const calendarColors = {
  orange: { label: '橙', value: '#ff8059' },
  mint: { label: '緑', value: '#82cbb6' },
  blue: { label: '青', value: '#89affe' },
  purple: { label: '紫', value: '#c4a5f9' },
  gold: { label: '黄', value: '#e8c77a' },
} as const;

export type CalendarColor = keyof typeof calendarColors;
export type RepeatRule = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';

export const repeatLabels: Record<RepeatRule, string> = {
  none: '繰り返さない', daily: '毎日', weekly: '毎週', monthly: '毎月', yearly: '毎年',
};

export interface CalendarEvent {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  repeat: RepeatRule;
  repeatUntil: string;
  color: CalendarColor;
  note: string;
}

export interface Occurrence {
  event: CalendarEvent;
  startDate: string;
  endDate: string;
}

export function localDateKey(date = new Date()): string {
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' +
    String(date.getDate()).padStart(2, '0');
}

function utc(date: string) {
  return new Date(date + 'T00:00:00Z');
}

function fromUtc(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function validDate(date: string) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < DATE_MIN || date > DATE_MAX) return false;
  const candidate = utc(date);
  return Number.isFinite(candidate.getTime()) && fromUtc(candidate) === date;
}

export function plusDays(date: string, count: number) {
  return fromUtc(new Date(utc(date).getTime() + count * dayMs));
}

export function daysBetween(start: string, end: string) {
  return Math.round((utc(end).getTime() - utc(start).getTime()) / dayMs);
}

export function plusMonths(date: string, count: number) {
  const value = utc(date);
  const day = value.getUTCDate();
  value.setUTCDate(1);
  value.setUTCMonth(value.getUTCMonth() + count);
  const end = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + 1, 0)).getUTCDate();
  value.setUTCDate(Math.min(end, day));
  return fromUtc(value);
}

export function weekStart(date: string) {
  return plusDays(date, -((utc(date).getUTCDay() + 6) % 7));
}

export function monthStart(date: string) {
  return date.slice(0, 7) + '-01';
}

export function calendarDateLabel(date: string, mode: 'month' | 'short' | 'full' = 'full') {
  const value = utc(date);
  const month = value.getUTCMonth() + 1;
  const day = value.getUTCDate();
  if (mode === 'month') return value.getUTCFullYear() + '年' + month + '月';
  if (mode === 'short') return month + '月' + day + '日';
  return month + '月' + day + '日（' + '日月火水木金土'[value.getUTCDay()] + '）';
}

function occurrenceIndex(start: string, day: string, repeat: RepeatRule) {
  if (repeat === 'daily') return daysBetween(start, day);
  if (repeat === 'weekly') return Math.floor(daysBetween(start, day) / 7);
  const a = utc(start);
  const b = utc(day);
  if (repeat === 'yearly') return b.getUTCFullYear() - a.getUTCFullYear();
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
}

function occurrenceStart(event: CalendarEvent, index: number) {
  if (event.repeat === 'daily') return plusDays(event.startDate, index);
  if (event.repeat === 'weekly') return plusDays(event.startDate, index * 7);
  return plusMonths(event.startDate, index * (event.repeat === 'yearly' ? 12 : 1));
}

export function occurrencesForRange(events: CalendarEvent[], start: string, end: string) {
  const entries = new Map<string, Occurrence[]>();
  for (const event of events) {
    if (!isCalendarEvent(event)) continue;
    const span = daysBetween(event.startDate, event.endDate);
    if (event.startDate > end) continue;
    const earliest = plusDays(start, -span);
    const countFrom = event.repeat === 'none' ? 0 : Math.max(0, occurrenceIndex(event.startDate, earliest, event.repeat));
    const countThrough = event.repeat === 'none' ? 0 : occurrenceIndex(event.startDate, end, event.repeat);
    for (let index = countFrom; index <= countThrough; index++) {
      const from = event.repeat === 'none' ? event.startDate : occurrenceStart(event, index);
      if (from > end || (event.repeatUntil && from > event.repeatUntil)) break;
      const through = plusDays(from, span);
      if (through < start) continue;
      for (let day = from < start ? start : from; day <= end && day <= through; day = plusDays(day, 1)) {
        // A timed event ending exactly at midnight does not occupy the next day.
        if (!event.allDay && from !== through && day === through && event.endTime === '00:00') break;
        const occurrence = { event, startDate: from, endDate: through };
        const current = entries.get(day);
        if (current) current.push(occurrence);
        else entries.set(day, [occurrence]);
      }
    }
  }
  for (const [day, rows] of entries) {
    rows.sort((a, b) => Number(b.event.allDay) - Number(a.event.allDay) ||
      eventTimeForDay(a, day).localeCompare(eventTimeForDay(b, day)) ||
      a.event.title.localeCompare(b.event.title, 'ja'));
  }
  return entries;
}

export function getTodayEvents(events: CalendarEvent[], date = localDateKey()) {
  return occurrencesForRange(events, date, date).get(date) ?? [];
}

export function eventTimeForDay(occurrence: Occurrence, day: string) {
  if (occurrence.event.allDay) return '';
  return occurrence.startDate < day ? '00:00' : occurrence.event.startTime;
}

export function occurrenceTimeLabel(occurrence: Occurrence, day: string) {
  const { event, startDate, endDate } = occurrence;
  if (event.allDay) return '終日';
  if (startDate < day && endDate > day) return '終日継続';
  if (startDate < day) return event.endTime + ' まで';
  if (endDate > day) return event.startTime + ' から';
  return event.startTime + '–' + event.endTime;
}

export function eventStartMs(occurrence: Occurrence) {
  return new Date(occurrence.startDate + 'T' + (occurrence.event.allDay ? '00:00' : occurrence.event.startTime) + ':00').getTime();
}

function validTime(time: string) {
  return typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

export function isCalendarEvent(event: unknown): event is CalendarEvent {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return false;
  const row = event as CalendarEvent;
  if (typeof row.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(row.id) ||
    typeof row.title !== 'string' || !row.title.trim() || row.title.length > 100 ||
    typeof row.note !== 'string' || row.note.length > 1000 ||
    typeof row.allDay !== 'boolean' || typeof row.color !== 'string' || !Object.hasOwn(calendarColors, row.color) ||
    typeof row.repeat !== 'string' || !Object.hasOwn(repeatLabels, row.repeat) ||
    !validDate(row.startDate) || !validDate(row.endDate) ||
    !validTime(row.startTime) || !validTime(row.endTime)) return false;
  if (row.repeatUntil !== '' && (row.repeat === 'none' || !validDate(row.repeatUntil) || row.repeatUntil < row.startDate)) return false;
  const span = daysBetween(row.startDate, row.endDate);
  return span >= 0 && span <= 30 && (row.allDay || span > 0 || row.startTime < row.endTime);
}

export function isCalendarState(value: unknown): value is CalendarEvent[] {
  return Array.isArray(value) && value.length <= 500 && value.every(isCalendarEvent) &&
    new Set(value.map((event) => event.id)).size === value.length;
}
