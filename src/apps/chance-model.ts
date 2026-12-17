export type ChanceMode = 'dice' | 'coin' | 'wheel' | 'number';
export type Option = { id: string; label: string; weight: number };
export type DrawEntry = { id: string; mode: ChanceMode; text: string; createdAt: number };
export type Vector3 = readonly [number, number, number];
export type Quaternion = readonly [number, number, number, number];
type WordSource = () => number;

export const MIN_INTEGER = -1_000_000_000;
export const MAX_INTEGER = 1_000_000_000;
export const MAX_DRAW = 12;
export const MAX_OPTIONS = 12;
export const MAX_WEIGHT = 10;
export const MAX_LABEL = 32;
export const MAX_HISTORY = 16;
export const MODES: readonly ChanceMode[] = ['dice', 'coin', 'wheel', 'number'];
export const IDENTITY: Quaternion = [0, 0, 0, 1];

const word = new Uint32Array(1);
const nextWord = () => globalThis.crypto.getRandomValues(word)[0];

export function randomBelow(bound: number, source: WordSource = nextWord): number {
  const range = 2 ** 32;
  if (!Number.isInteger(bound) || bound < 1 || bound > range) throw new RangeError('Invalid random span');
  const threshold = range - (range % bound);
  let sample = source();
  while (sample >= threshold) sample = source();
  return sample % bound;
}

export function readInteger(value: string): number | null {
  const normalized = value.normalize('NFKC').trim().replace(/^−/, '-');
  if (!/^[-+]?\d+$/.test(normalized)) return null;
  const number = Number(normalized);
  return Number.isSafeInteger(number) && number >= MIN_INTEGER && number <= MAX_INTEGER ? number : null;
}

export function drawIntegers(min: number, max: number, count: number, distinct: boolean, source?: WordSource): number[] {
  const span = max - min + 1;
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < MIN_INTEGER || max > MAX_INTEGER ||
      span < 1 || !Number.isInteger(count) || count < 1 || count > MAX_DRAW || (distinct && count > span)) {
    throw new RangeError('Invalid integer draw bounds');
  }
  if (!distinct) return Array.from({ length: count }, () => min + randomBelow(span, source));

  const replacements = new Map<number, number>();
  return Array.from({ length: count }, (_, index) => {
    const last = span - index - 1;
    const pulled = randomBelow(last + 1, source);
    const value = replacements.get(pulled) ?? pulled;
    replacements.set(pulled, replacements.get(last) ?? last);
    return min + value;
  });
}

export type Slice = Option & { start: number; end: number };

export function wheelSlices(options: readonly Option[]): Slice[] {
  const eligible = options.filter((option) => option.label.trim() && option.weight > 0);
  const total = eligible.reduce((sum, option) => sum + option.weight, 0);
  let prefix = 0;
  return eligible.map((option) => {
    const start = 360 * prefix / total;
    prefix += option.weight;
    return { ...option, label: option.label.trim(), start, end: 360 * prefix / total };
  });
}

export function weightedChoice(slices: readonly Slice[], source?: WordSource): Slice {
  const total = slices.reduce((sum, choice) => sum + choice.weight, 0);
  let ticket = randomBelow(total, source);
  for (const slice of slices) {
    if (ticket < slice.weight) return slice;
    ticket -= slice.weight;
  }
  throw new RangeError('Invalid wheel draw bounds');
}

export function normalizeAngle(value: number): number {
  return (value % 360 + 360) % 360;
}

export function wheelStop(previous: number, winner: Slice, jitter: number): number {
  const center = (winner.start + winner.end) / 2;
  const offset = Math.max(-.28, Math.min(.28, jitter)) * (winner.end - winner.start);
  return previous + 360 * 4 + normalizeAngle(-center - offset - previous);
}

function circlePoint(angle: number, radius: number): [number, number] {
  const radians = (angle - 90) * Math.PI / 180;
  return [Math.cos(radians) * radius, Math.sin(radians) * radius];
}

export function wheelSector(start: number, end: number, radius: number): string {
  const [a, b] = circlePoint(start, radius);
  const [c, d] = circlePoint(end, radius);
  return `M0 0 L${a} ${b} A${radius} ${radius} 0 ${end - start > 180 ? 1 : 0} 1 ${c} ${d} Z`;
}

export function wheelLabel(slice: Slice, radius: number): [number, number] {
  return circlePoint((slice.start + slice.end) / 2, radius);
}

export function rotation(axis: Vector3, radians: number): Quaternion {
  const magnitude = Math.hypot(...axis);
  if (!magnitude) return IDENTITY;
  const rate = Math.sin(radians / 2) / magnitude;
  return [axis[0] * rate, axis[1] * rate, axis[2] * rate, Math.cos(radians / 2)];
}

export function times(a: Quaternion, b: Quaternion): Quaternion {
  const [x, y, z, w] = a;
  const [i, j, k, l] = b;
  return [
    w * i + x * l + y * k - z * j,
    w * j - x * k + y * l + z * i,
    w * k + x * j - y * i + z * l,
    w * l - x * i - y * j - z * k,
  ];
}

export function blend(a: Quaternion, b: Quaternion, t: number): Quaternion {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = dot >= 0 ? 1 : -1;
  const angle = Math.acos(Math.min(1, Math.abs(dot)));
  const sine = Math.sin(angle);
  const start = sine > 1e-5 ? Math.sin((1 - t) * angle) / sine : 1 - t;
  const end = sign * (sine > 1e-5 ? Math.sin(t * angle) / sine : t);
  return [
    a[0] * start + b[0] * end, a[1] * start + b[1] * end,
    a[2] * start + b[2] * end, a[3] * start + b[3] * end,
  ];
}

export function poseForFace(face: number): Quaternion {
  switch (face) {
    case 2: return rotation([0, 1, 0], -Math.PI / 2);
    case 3: return rotation([1, 0, 0], -Math.PI / 2);
    case 4: return rotation([1, 0, 0], Math.PI / 2);
    case 5: return rotation([0, 1, 0], Math.PI / 2);
    case 6: return rotation([0, 1, 0], Math.PI);
    default: return IDENTITY;
  }
}

export function poseForCoin(face: number): Quaternion {
  return face === 0 ? IDENTITY : rotation([0, 1, 0], Math.PI);
}

export function matrix3d([x, y, z, w]: Quaternion): string {
  return `matrix3d(${[
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
    0, 0, 0, 1,
  ].map((value) => Number(value.toFixed(6))).join(',')})`;
}

export function dampedFlight(progress: number, height: number): number {
  const t = Math.max(0, Math.min(1, progress));
  // Successive flights shorten with the lost rebound speed at each floor contact.
  const flights = [{ end: .56, scale: 1 }, { end: .82, scale: .22 }, { end: .96, scale: .054 }];
  let start = 0;
  for (const flight of flights) {
    if (t < flight.end) {
      const u = (t - start) / (flight.end - start);
      return -4 * height * flight.scale * u * (1 - u);
    }
    start = flight.end;
  }
  return 0;
}

function safeId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9-]{1,64}$/i.test(value);
}

export function validateChanceChoices(value: unknown): value is Option[] {
  if (!Array.isArray(value) || value.length > MAX_OPTIONS) return false;
  const ids = new Set();
  for (const option of value) {
    if (!option || !safeId(option.id) || ids.has(option.id) || typeof option.label !== 'string' ||
        option.label.length > MAX_LABEL || !Number.isInteger(option.weight) || option.weight < 1 ||
        option.weight > MAX_WEIGHT) return false;
    ids.add(option.id);
  }
  return true;
}

export function validateChanceHistory(value: unknown): value is DrawEntry[] {
  if (!Array.isArray(value) || value.length > MAX_HISTORY) return false;
  const ids = new Set<string>();
  return value.every((entry) => {
    if (!entry || !safeId(entry.id) || ids.has(entry.id) || !MODES.includes(entry.mode) ||
        typeof entry.text !== 'string' || entry.text.length === 0 || entry.text.length > 256 ||
        !Number.isSafeInteger(entry.createdAt) || entry.createdAt < 0 ||
        entry.createdAt > 8_640_000_000_000_000) return false;
    ids.add(entry.id);
    return true;
  });
}
