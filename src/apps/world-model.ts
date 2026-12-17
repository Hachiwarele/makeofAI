export const WORLD_KEY = 'world.cities';

export interface City {
  id: string;
  name: string;
  country: string;
  zone: string;
  latitude: number;
  longitude: number;
}

const cityRows = [
  ['tokyo', '東京', '日本', 'Asia/Tokyo', 35.68, 139.69],
  ['seoul', 'ソウル', '韓国', 'Asia/Seoul', 37.57, 126.98],
  ['shanghai', '上海', '中国', 'Asia/Shanghai', 31.23, 121.47],
  ['hong-kong', '香港', '中国', 'Asia/Hong_Kong', 22.32, 114.17],
  ['taipei', '台北', '台湾', 'Asia/Taipei', 25.03, 121.57],
  ['manila', 'マニラ', 'フィリピン', 'Asia/Manila', 14.60, 120.98],
  ['singapore', 'シンガポール', 'シンガポール', 'Asia/Singapore', 1.35, 103.82],
  ['jakarta', 'ジャカルタ', 'インドネシア', 'Asia/Jakarta', -6.21, 106.85],
  ['bangkok', 'バンコク', 'タイ', 'Asia/Bangkok', 13.76, 100.50],
  ['hanoi', 'ハノイ', 'ベトナム', 'Asia/Ho_Chi_Minh', 21.03, 105.85],
  ['kolkata', 'コルカタ', 'インド', 'Asia/Kolkata', 22.57, 88.36],
  ['kathmandu', 'カトマンズ', 'ネパール', 'Asia/Kathmandu', 27.72, 85.32],
  ['dubai', 'ドバイ', 'アラブ首長国連邦', 'Asia/Dubai', 25.20, 55.27],
  ['riyadh', 'リヤド', 'サウジアラビア', 'Asia/Riyadh', 24.71, 46.68],
  ['sydney', 'シドニー', 'オーストラリア', 'Australia/Sydney', -33.87, 151.21],
  ['melbourne', 'メルボルン', 'オーストラリア', 'Australia/Melbourne', -37.81, 144.96],
  ['adelaide', 'アデレード', 'オーストラリア', 'Australia/Adelaide', -34.93, 138.60],
  ['perth', 'パース', 'オーストラリア', 'Australia/Perth', -31.95, 115.86],
  ['auckland', 'オークランド', 'ニュージーランド', 'Pacific/Auckland', -36.85, 174.76],
  ['honolulu', 'ホノルル', 'アメリカ', 'Pacific/Honolulu', 21.31, -157.86],
  ['anchorage', 'アンカレッジ', 'アメリカ', 'America/Anchorage', 61.22, -149.90],
  ['los-angeles', 'ロサンゼルス', 'アメリカ', 'America/Los_Angeles', 34.05, -118.24],
  ['san-francisco', 'サンフランシスコ', 'アメリカ', 'America/Los_Angeles', 37.77, -122.42],
  ['denver', 'デンバー', 'アメリカ', 'America/Denver', 39.74, -104.99],
  ['chicago', 'シカゴ', 'アメリカ', 'America/Chicago', 41.88, -87.63],
  ['new-york', 'ニューヨーク', 'アメリカ', 'America/New_York', 40.71, -74.01],
  ['toronto', 'トロント', 'カナダ', 'America/Toronto', 43.65, -79.38],
  ['vancouver', 'バンクーバー', 'カナダ', 'America/Vancouver', 49.28, -123.12],
  ['mexico-city', 'メキシコシティ', 'メキシコ', 'America/Mexico_City', 19.43, -99.13],
  ['bogota', 'ボゴタ', 'コロンビア', 'America/Bogota', 4.71, -74.07],
  ['lima', 'リマ', 'ペルー', 'America/Lima', -12.05, -77.04],
  ['santiago', 'サンティアゴ', 'チリ', 'America/Santiago', -33.45, -70.67],
  ['buenos-aires', 'ブエノスアイレス', 'アルゼンチン', 'America/Argentina/Buenos_Aires', -34.60, -58.38],
  ['sao-paulo', 'サンパウロ', 'ブラジル', 'America/Sao_Paulo', -23.55, -46.63],
  ['reykjavik', 'レイキャビク', 'アイスランド', 'Atlantic/Reykjavik', 64.15, -21.94],
  ['london', 'ロンドン', 'イギリス', 'Europe/London', 51.51, -0.13],
  ['dublin', 'ダブリン', 'アイルランド', 'Europe/Dublin', 53.35, -6.26],
  ['lisbon', 'リスボン', 'ポルトガル', 'Europe/Lisbon', 38.72, -9.14],
  ['madrid', 'マドリード', 'スペイン', 'Europe/Madrid', 40.42, -3.70],
  ['paris', 'パリ', 'フランス', 'Europe/Paris', 48.86, 2.35],
  ['amsterdam', 'アムステルダム', 'オランダ', 'Europe/Amsterdam', 52.37, 4.90],
  ['berlin', 'ベルリン', 'ドイツ', 'Europe/Berlin', 52.52, 13.41],
  ['rome', 'ローマ', 'イタリア', 'Europe/Rome', 41.90, 12.50],
  ['athens', 'アテネ', 'ギリシャ', 'Europe/Athens', 37.98, 23.73],
  ['istanbul', 'イスタンブール', 'トルコ', 'Europe/Istanbul', 41.01, 28.98],
  ['stockholm', 'ストックホルム', 'スウェーデン', 'Europe/Stockholm', 59.33, 18.07],
  ['helsinki', 'ヘルシンキ', 'フィンランド', 'Europe/Helsinki', 60.17, 24.94],
  ['moscow', 'モスクワ', 'ロシア', 'Europe/Moscow', 55.76, 37.62],
  ['cairo', 'カイロ', 'エジプト', 'Africa/Cairo', 30.04, 31.24],
  ['casablanca', 'カサブランカ', 'モロッコ', 'Africa/Casablanca', 33.57, -7.59],
  ['nairobi', 'ナイロビ', 'ケニア', 'Africa/Nairobi', -1.29, 36.82],
  ['cape-town', 'ケープタウン', '南アフリカ', 'Africa/Johannesburg', -33.92, 18.42],
] as const;

export const cities: City[] = cityRows.map(([id, name, country, zone, latitude, longitude]) =>
  ({ id, name, country, zone, latitude, longitude }));

export const cityById = new Map(cities.map((city) => [city.id, city]));
export const defaultWorldCities = ['tokyo', 'london', 'new-york', 'singapore'];
export const WORLD_LIMIT = 20;

export function isWorldState(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= WORLD_LIMIT &&
    value.every((id) => typeof id === 'string' && cityById.has(id)) && new Set(value).size === value.length;
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function getFormatter(zone: string) {
  let formatter = dateFormatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit',
      minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: zone,
    });
    dateFormatters.set(zone, formatter);
  }
  return formatter;
}

export function cityTime(timestamp: number, zone: string) {
  const parts = getFormatter(zone).formatToParts(timestamp);
  const values = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
  const day = Date.UTC(values.year, values.month - 1, values.day);
  const dateWithShift = day + ((values.hour * 60 + values.minute) * 60 + values.second) * 1000;
  return {
    hour: values.hour, minute: values.minute, second: values.second, day,
    offsetMinutes: Math.round((dateWithShift - timestamp) / 60_000),
    text: String(values.hour).padStart(2, '0') + ':' + String(values.minute).padStart(2, '0'),
  };
}

export function offsetLabel(minutes: number, label = '') {
  const sign = minutes >= 0 ? '+' : '−';
  const hours = Math.floor(Math.abs(minutes) / 60);
  const rest = Math.abs(minutes) % 60;
  if (label === 'UTC') return 'UTC' + sign + String(hours).padStart(2, '0') + ':' + String(rest).padStart(2, '0');
  if (minutes === 0) return '時差なし';
  return sign + hours + '時間' + (rest ? rest + '分' : '');
}

const radians = Math.PI / 180;
const turn = 2 * Math.PI;

export function wrapLongitude(angle: number) {
  return ((angle + Math.PI) % turn + turn) % turn - Math.PI;
}

export function sphereVector(latitude: number, longitude: number) {
  return [Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude), Math.cos(latitude) * Math.cos(longitude)] as const;
}

export function solarPosition(timestamp: number) {
  const j2000Days = timestamp / 86_400_000 - 10_957.5;
  const anomaly = (357.529 + 0.98560028 * j2000Days) * radians;
  const meanLongitude = (280.459 + 0.98564736 * j2000Days) * radians;
  const ecliptic = meanLongitude + (1.915 * Math.sin(anomaly) + 0.020 * Math.sin(2 * anomaly)) * radians;
  const tilt = (23.439 - 0.00000036 * j2000Days) * radians;
  const rightAscension = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic));
  const sidereal = (280.46061837 + 360.98564736629 * j2000Days) * radians;
  return { latitude: Math.asin(Math.sin(tilt) * Math.sin(ecliptic)), longitude: wrapLongitude(rightAscension - sidereal) };
}

export function isDaytime(city: City, timestamp: number) {
  const solar = solarPosition(timestamp);
  const point = sphereVector(city.latitude * radians, city.longitude * radians);
  const sun = sphereVector(solar.latitude, solar.longitude);
  return point[0] * sun[0] + point[1] * sun[1] + point[2] * sun[2] >= 0;
}

export function findCities(query: string, excluded: string[]) {
  const normalize = (value: string) => value.toLowerCase().normalize('NFKC')
    .replace(/[ァ-ヶ]/g, (character) => String.fromCharCode(character.charCodeAt(0) - 0x60));
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return cities.filter((city) => !excluded.includes(city.id) && words.every((word) =>
    normalize([city.name, city.country, city.id.replaceAll('-', ' '), city.zone.replaceAll('_', ' ')].join(' ')).includes(word)));
}
