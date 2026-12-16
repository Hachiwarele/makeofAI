export const STORAGE_KEY = 'teirecho.v1';
export const MAX_BACKUP = 1024 * 1024;
export const MAX_ITEMS = 500;
export const MAX_RECORDS = 3000;
export const MIN_DATE = '1900-01-01';
export const MAX_DATE = '2200-12-31';
export const PLACES = {
  kitchen: { name: 'キッチン', icon: 'cup' },
  bath: { name: '水まわり', icon: 'drop' },
  living: { name: 'リビング', icon: 'lamp' },
  bedroom: { name: '寝室', icon: 'moon' },
  entry: { name: '玄関・屋外', icon: 'door' },
  other: { name: 'その他', icon: 'box' },
};
export const FILTERS = [
  ['all', 'すべて'], ['overdue', '期限超過'], ['week', '今週の予定'], ['later', '今週より先'],
];
const dayMs = 86400000;
const weekdays = '日月火水木金土';
const iso = (date) => date.toISOString().slice(0, 10);
const asUTC = (value) => new Date(value + 'T00:00:00Z');
const idPattern = /^[a-z0-9-]{1,64}$/;

export function todayAt(date = new Date()) {
  return [
    date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < MIN_DATE || value > MAX_DATE) {
    return false;
  }
  const date = asUTC(value);
  return Number.isFinite(date.getTime()) && iso(date) === value;
}

export function addDays(value, days) {
  return iso(new Date(asUTC(value).getTime() + days * dayMs));
}

export function nextDue(item) {
  const last = item.records.at(-1) || item.firstDue;
  if (!item.records.length) return last;
  if (item.unit === 'days') return addDays(last, item.interval);
  const date = asUTC(last);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + item.interval);
  const monthEnd = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, monthEnd));
  return iso(date);
}

export function dateLabel(value, style = 'short') {
  const date = asUTC(value);
  const monthDay = date.getUTCMonth() + 1 + '月' + date.getUTCDate() + '日';
  if (style === 'full') return date.getUTCFullYear() + '年' + monthDay;
  if (style === 'weekday') return monthDay + '（' + weekdays[date.getUTCDay()] + '）';
  return monthDay;
}

export function intervalLabel(item) {
  return item.interval + (item.unit === 'days' ? '日ごと' : 'か月ごと');
}

export function dueStatus(due, today) {
  const days = Math.round((asUTC(due) - asUTC(today)) / dayMs);
  if (days < 0) return { tone: 'overdue', label: -days + '日超過' };
  if (days === 0) return { tone: 'due', label: '今日まで' };
  if (days === 1) return { tone: 'due', label: '明日まで' };
  if (days <= 7) return { tone: 'soon', label: 'あと' + days + '日' };
  return { tone: 'later', label: '予定あり' };
}

export function weekBounds(today) {
  const weekday = asUTC(today).getUTCDay();
  const start = addDays(today, -((weekday + 6) % 7));
  return { start, end: addDays(start, 6) };
}

export function scheduled(items, today, { scope = 'all', place = 'all', query = '' } = {}) {
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean);
  const { end } = weekBounds(today);
  return items.map((item) => ({ item, due: nextDue(item) })).filter(({ item, due }) => {
    if (place !== 'all' && item.place !== place) return false;
    if (scope === 'overdue' && due >= today) return false;
    if (scope === 'week' && (due < today || due > end)) return false;
    if (scope === 'later' && due <= end) return false;
    const haystack = normalizeSearch(item.name + ' ' + PLACES[item.place].name + ' ' + item.note);
    return words.every((word) => haystack.includes(word));
  }).sort((a, b) => a.due.localeCompare(b.due) || a.item.name.localeCompare(b.item.name, 'ja'));
}

function normalizeSearch(value) {
  return value.normalize('NFKC').toLocaleLowerCase('ja').replace(/[ァ-ヶ]/g, (character) =>
    String.fromCharCode(character.charCodeAt(0) - 0x60));
}

export function recordHistory(items) {
  return items.flatMap((item) => item.records.map((date) => ({ item, date })))
    .sort((a, b) => b.date.localeCompare(a.date) || a.item.name.localeCompare(b.item.name, 'ja'));
}

export function recordCount(items) {
  return items.reduce((sum, item) => sum + item.records.length, 0);
}

export function freshState() {
  return { version: 1, mode: 'personal', items: [] };
}

export function sampleState(today) {
  const samples = [
    ['hood', 'レンジフードのフィルター交換', 'kitchen', 1, 'months', -3, [], '替えのフィルターはシンク下に保管。'],
    ['drain', '浴室の排水口を掃除', 'bath', 14, 'days', 0, [-14], 'ヘアキャッチャーと排水トラップを洗う。'],
    ['air', '空気清浄機のフィルター掃除', 'living', 1, 'months', 3, [], '掃除機でプレフィルターのほこりを取る。'],
    ['bed', '寝具を洗う', 'bedroom', 14, 'days', 5, [-9], '洗濯表示を確認してから洗う。'],
    ['entry', '玄関のたたきを掃除', 'entry', 30, 'days', 12, [-18], '砂を掃き出してから水拭きする。'],
    ['fire', '非常用ライトの電池を確認', 'other', 3, 'months', 35, [], '点灯を確認。予備の電池も点検する。'],
  ];
  const items = samples.map(([id, name, place, interval, unit, offset, records, note]) => ({
    id, name, place, interval, unit, firstDue: addDays(today, offset), note,
    records: records.map((days) => addDays(today, days)),
  }));
  return { version: 1, mode: 'sample', items };
}

export class DataError extends Error {}

export function parseBackup(raw) {
  if (new TextEncoder().encode(raw).byteLength > MAX_BACKUP) {
    throw new DataError('ファイルが大きすぎます。1 MB 以下のバックアップを選んでください。');
  }
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new DataError('JSON を読み取れません。手入れ帖から書き出したファイルを選んでください。');
  }
  if (!value || value.version !== 1 || !['sample', 'personal'].includes(value.mode) ||
    !Array.isArray(value.items) || value.items.length > MAX_ITEMS) {
    throw new DataError('対応していないバックアップ形式です。');
  }
  const ids = new Set();
  let total = 0;
  const items = value.items.map((item, index) => {
    if (!item || typeof item.id !== 'string' || !idPattern.test(item.id) || ids.has(item.id) ||
      typeof item.name !== 'string' || !item.name.trim() || item.name.length > 72 ||
      typeof item.place !== 'string' || !Object.hasOwn(PLACES, item.place) ||
      !['days', 'months'].includes(item.unit) || !Number.isInteger(item.interval) ||
      item.interval < 1 || item.interval > (item.unit === 'days' ? 730 : 24) ||
      !validDate(item.firstDue) || typeof item.note !== 'string' || item.note.length > 500 ||
      !Array.isArray(item.records)) {
      throw new DataError('項目 ' + (index + 1) + ' の登録内容に誤りがあります。');
    }
    ids.add(item.id);
    total += item.records.length;
    if (total > MAX_RECORDS ||
      item.records.some((date, i) => !validDate(date) || (i > 0 && date <= item.records[i - 1]))) {
      throw new DataError('完了履歴の日付または件数に誤りがあります。');
    }
    const { id, name, place, unit, interval, firstDue, note, records } = item;
    return { id, name: name.trim(), place, unit, interval, firstDue, note, records };
  });
  return { version: 1, mode: value.mode, items };
}
