import Decimal from 'decimal.js';

const D = Decimal.clone({
  precision: 44,
  rounding: Decimal.ROUND_HALF_EVEN,
  toExpNeg: -7,
  toExpPos: 14,
  minE: -2048,
  maxE: 2048,
});

type Unit = { id: string; name: string; symbol: string; scale: string; divisor?: string };
type Category = { name: string; units: Unit[] };
const unit = (id: string, name: string, symbol: string, scale: string, divisor?: string): Unit => ({
  id, name, symbol, scale, divisor,
});

export const UNIT_CATEGORIES = {
  length: { name: '長さ', units: [
    unit('m', 'メートル', 'm', '1'), unit('cm', 'センチメートル', 'cm', '0.01'),
    unit('mm', 'ミリメートル', 'mm', '0.001'), unit('km', 'キロメートル', 'km', '1000'),
    unit('in', 'インチ', 'in', '0.0254'), unit('ft', 'フィート', 'ft', '0.3048'),
    unit('yd', 'ヤード', 'yd', '0.9144'), unit('mi', 'マイル', 'mi', '1609.344'),
    unit('nmi', '海里', 'NM', '1852'),
  ] },
  mass: { name: '質量', units: [
    unit('kg', 'キログラム', 'kg', '1'), unit('g', 'グラム', 'g', '0.001'),
    unit('mg', 'ミリグラム', 'mg', '0.000001'), unit('t', 'トン', 't', '1000'),
    unit('lb', 'ポンド', 'lb', '0.45359237'), unit('oz', 'オンス', 'oz', '0.028349523125'),
  ] },
  temperature: { name: '温度', units: [
    unit('c', '摂氏', '°C', '1'), unit('f', '華氏', '°F', '1'), unit('k', 'ケルビン', 'K', '1'),
  ] },
  area: { name: '面積', units: [
    unit('m2', '平方メートル', 'm²', '1'), unit('tsubo', '坪', '坪', '400', '121'),
    unit('cm2', '平方センチメートル', 'cm²', '0.0001'), unit('km2', '平方キロメートル', 'km²', '1000000'),
    unit('ha', 'ヘクタール', 'ha', '10000'), unit('a', 'アール', 'a', '100'),
    unit('ft2', '平方フィート', 'ft²', '0.09290304'), unit('acre', 'エーカー', 'ac', '4046.8564224'),
  ] },
  volume: { name: '体積', units: [
    unit('l', 'リットル', 'L', '1'), unit('ml', 'ミリリットル', 'mL', '0.001'),
    unit('m3', '立方メートル', 'm³', '1000'), unit('cup-jp', 'カップ（日本）', 'cup', '0.2'),
    unit('tbsp-jp', '大さじ（日本）', '大さじ', '0.015'), unit('tsp-jp', '小さじ（日本）', '小さじ', '0.005'),
    unit('cup-us', 'カップ（米国）', 'cup US', '0.2365882365'), unit('gal-us', '液量ガロン（米国）', 'gal US', '3.785411784'),
    unit('floz-us', '液量オンス（米国）', 'fl oz US', '0.0295735295625'),
  ] },
  speed: { name: '速度', units: [
    unit('kmh', 'キロメートル毎時', 'km/h', '1000', '3600'), unit('ms', 'メートル毎秒', 'm/s', '1'),
    unit('mph', 'マイル毎時', 'mph', '0.44704'), unit('kn', 'ノット', 'kn', '1852', '3600'),
    unit('fts', 'フィート毎秒', 'ft/s', '0.3048'),
  ] },
  time: { name: '時間', units: [
    unit('h', '時間', 'h', '3600'), unit('min', '分', 'min', '60'),
    unit('s', '秒', 's', '1'), unit('ms', 'ミリ秒', 'ms', '0.001'),
    unit('day', '日（24時間）', 'd', '86400'), unit('week', '週（7日間）', 'wk', '604800'),
  ] },
  data: { name: 'データ容量', units: [
    unit('gb', 'ギガバイト', 'GB', '1000000000'), unit('mb', 'メガバイト', 'MB', '1000000'),
    unit('kb', 'キロバイト', 'kB', '1000'), unit('byte', 'バイト', 'B', '1'),
    unit('bit', 'ビット', 'bit', '0.125'), unit('tb', 'テラバイト', 'TB', '1000000000000'),
    unit('kib', 'キビバイト', 'KiB', '1024'), unit('mib', 'メビバイト', 'MiB', '1048576'),
    unit('gib', 'ギビバイト', 'GiB', '1073741824'), unit('tib', 'テビバイト', 'TiB', '1099511627776'),
  ] },
} satisfies Record<string, Category>;

export type CategoryId = keyof typeof UNIT_CATEGORIES;
export type ConversionEntry = { from: string; to: string; input: string };
export type ConversionData = { category: CategoryId; entries: Partial<Record<CategoryId, ConversionEntry>> };
export type ConversionResult =
  | { status: 'empty' }
  | { status: 'invalid'; message: string }
  | { status: 'valid'; value: string; display: string; rounded: boolean };

export const UNIT_INPUT_LIMIT = 96;
export const INITIAL_CONVERSION: ConversionData = { category: 'length', entries: {} };

export function defaultConversion(category: CategoryId): ConversionEntry {
  const units = UNIT_CATEGORIES[category].units;
  return { from: units[0].id, to: units[1].id, input: '1' };
}

function numericInput(input: string) {
  const text = input.normalize('NFKC').trim().replace(/[−–]/g, '-');
  if (/^[+-]?(?:\.|)$/.test(text)) return null;
  const ungrouped = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d*)?(?:e[+-]?\d{1,3})?$/i.test(text)
    ? text.replaceAll(',', '') : text;
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d{1,3})?$/i.test(ungrouped)) {
    throw new Error('数値を入力してください');
  }
  const decimal = new D(ungrouped);
  if (!decimal.isFinite() || Math.abs(decimal.e) > 300) {
    throw new Error('換算できる範囲を超えています');
  }
  return decimal;
}

export function signFlip(input: string) {
  const normalized = input.normalize('NFKC').trim().replace(/[−–]/g, '-');
  if (normalized.startsWith('-')) return normalized.slice(1);
  return '-' + normalized.replace(/^\+/, '');
}

function temperature(value: Decimal, from: string, to: string) {
  const celsius = from === 'f' ? value.minus(32).times(5).div(9) :
    from === 'k' ? value.minus('273.15') : value;
  if (celsius.lt('-273.15')) throw new Error('絶対零度より低い温度です');
  if (from === to) return value;
  if (to === 'f') return celsius.times(9).div(5).plus(32);
  if (to === 'k') return celsius.plus('273.15');
  return celsius;
}

export function convertNumeric(category: CategoryId, from: string, to: string, raw: string): ConversionResult {
  const units = UNIT_CATEGORIES[category].units;
  const source = units.find((item) => item.id === from);
  const target = units.find((item) => item.id === to);
  if (!source || !target) return { status: 'invalid', message: '同じ種類の単位を選んでください' };
  if (raw.length > UNIT_INPUT_LIMIT) return { status: 'invalid', message: '換算できる範囲を超えています' };
  try {
    const input = numericInput(raw);
    if (input === null) return { status: 'empty' };
    const result = category === 'temperature' ? temperature(input, from, to) :
      from === to ? input : input.times(source.scale).times(target.divisor ?? 1)
        .div(target.scale).div(source.divisor ?? 1);
    if (!result.isFinite() || Math.abs(result.e) > 300) throw new Error('換算できる範囲を超えています');
    const value = result.isZero() ? new D(0) : result;
    const display = value.toSignificantDigits(15);
    return { status: 'valid', value: value.toString(), display: display.toString(), rounded: !display.eq(value) };
  } catch (error) {
    return { status: 'invalid', message: error instanceof Error ? error.message : '数値を確認してください' };
  }
}

export function validateConversion(value: unknown): value is ConversionData {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Partial<ConversionData>;
  if (typeof data.category !== 'string' || !Object.hasOwn(UNIT_CATEGORIES, data.category) ||
    typeof data.entries !== 'object' || data.entries === null || Array.isArray(data.entries)) return false;
  return Object.entries(data.entries).every(([key, entry]) => {
    if (!Object.hasOwn(UNIT_CATEGORIES, key) || !entry || typeof entry !== 'object') return false;
    const units = UNIT_CATEGORIES[key as CategoryId].units;
    return typeof entry.input === 'string' && entry.input.length <= UNIT_INPUT_LIMIT &&
      units.some((item) => item.id === entry.from) && units.some((item) => item.id === entry.to);
  });
}
