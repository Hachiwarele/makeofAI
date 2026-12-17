import Decimal from 'decimal.js';

export type AngleMode = 'DEG' | 'RAD';

const D = Decimal.clone({
  precision: 52,
  rounding: Decimal.ROUND_HALF_EVEN,
  toExpNeg: -7,
  toExpPos: 16,
  minE: -1000000000,
  maxE: 1000000000,
});
const PI = new D('3.1415926535897932384626433832795028841971693993751058');
const E = new D('2.7182818284590452353602874713526624977572470936999596');

export const FORMULA_LIMIT = 280;
export const CALCULATOR_FUNCTIONS = [
  'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt', 'cbrt',
  'ln', 'log', 'abs', 'exp', 'floor', 'ceil', 'round',
] as const;
const functions = new Set<string>(CALCULATOR_FUNCTIONS);

class FormulaError extends Error {}
const syntax = () => { throw new FormulaError('式を確認してください'); };
const divideByZero = () => { throw new FormulaError('0 では割れません'); };
const outsideRange = () => { throw new FormulaError('計算できる範囲を超えています'); };
const outsideDomain = () => { throw new FormulaError('この関数では計算できない値です'); };

type Token = { type: 'number' | 'name' | 'symbol' | 'end'; value: string };
export type Calculation =
  | { status: 'empty' }
  | { status: 'valid'; value: string; display: string }
  | { status: 'invalid'; message: string };

function tokenize(expression: string) {
  const text = expression.normalize('NFKC').toLowerCase()
    .replace(/[−–]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/')
    .replace(/π/g, 'pi').replace(/√/g, 'sqrt');
  if (text.length > FORMULA_LIMIT) return outsideRange();
  const tokens: Token[] = [];
  let index = 0;
  while (index < text.length) {
    const tail = text.slice(index);
    const space = tail.match(/^\s+/);
    if (space) {
      index += space[0].length;
      continue;
    }
    const number = tail.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/);
    const name = tail.match(/^[a-z]+/);
    if (number) {
      tokens.push({ type: 'number', value: number[0] });
      index += number[0].length;
    } else if (name) {
      tokens.push({ type: 'name', value: name[0] });
      index += name[0].length;
    } else if ('+-*/^!%()'.includes(tail[0])) {
      tokens.push({ type: 'symbol', value: tail[0] });
      index++;
    } else {
      return syntax();
    }
  }
  tokens.push({ type: 'end', value: '' });
  return tokens;
}

function finite(value: Decimal) {
  if (!value.isFinite() || Math.abs(value.e) > 2048) return outsideRange();
  return value;
}

function factorial(value: Decimal) {
  if (!value.isInteger() || value.lt(0) || value.gt(200)) {
    throw new FormulaError('階乗は 0〜200 の整数で計算できます');
  }
  let total = new D(1);
  for (let n = 2; n <= value.toNumber(); n++) total = total.times(n);
  return total;
}

function trigonometric(name: string, value: Decimal, angle: AngleMode) {
  if (angle === 'DEG') {
    const degrees = value.mod(360);
    if (degrees.mod(90).isZero()) {
      const quarter = (degrees.div(90).toNumber() + 4) % 4;
      return quadrant(name, quarter);
    }
    value = degrees.times(PI).div(180);
  } else {
    if (value.abs().gt('1e12')) return outsideRange();
    const quadrants = value.div(PI).times(2);
    const rounded = quadrants.round();
    if (quadrants.minus(rounded).abs().lt('1e-49') && !rounded.isZero()) {
      return quadrant(name, rounded.mod(4).plus(4).mod(4).toNumber());
    }
  }
  if (name === 'sin') return value.sin();
  if (name === 'cos') return value.cos();
  return value.tan();
}

function quadrant(name: string, quarter: number) {
  if (name === 'sin') return new D([0, 1, 0, -1][quarter]);
  if (name === 'cos') return new D([1, 0, -1, 0][quarter]);
  if (quarter % 2) return outsideDomain();
  return new D(0);
}

function applyFunction(name: string, value: Decimal, angle: AngleMode) {
  switch (name) {
    case 'sin': case 'cos': case 'tan': return trigonometric(name, value, angle);
    case 'asin': case 'acos': case 'atan': {
      if (name !== 'atan' && value.abs().gt(1)) return outsideDomain();
      const result = name === 'asin' ? value.asin() : name === 'acos' ? value.acos() : value.atan();
      return angle === 'DEG' ? result.times(180).div(PI) : result;
    }
    case 'sqrt': return value.lt(0) ? outsideDomain() : value.sqrt();
    case 'cbrt': return value.cbrt();
    case 'ln': return value.lte(0) ? outsideDomain() : value.ln();
    case 'log': return value.lte(0) ? outsideDomain() : value.log(10);
    case 'abs': return value.abs();
    case 'exp': return value.abs().gt(5000) ? outsideRange() : value.exp();
    case 'floor': return value.floor();
    case 'ceil': return value.ceil();
    case 'round': return value.round();
    default: return syntax();
  }
}

class Parser {
  private tokens: Token[];
  private position = 0;
  private angle: AngleMode;
  private previous: string | undefined;

  constructor(expression: string, angle: AngleMode, previous?: string) {
    this.tokens = tokenize(expression);
    this.angle = angle;
    this.previous = previous;
  }

  evaluate() {
    const value = this.sum();
    if (this.current().type !== 'end') return syntax();
    return value;
  }

  private current() {
    return this.tokens[this.position];
  }

  private consume(value: string) {
    if (this.current().value !== value) return false;
    this.position++;
    return true;
  }

  private expect(value: string) {
    if (!this.consume(value)) return syntax();
  }

  private sum(): Decimal {
    let value = this.product();
    while (true) {
      if (this.consume('+')) value = finite(value.plus(this.product()));
      else if (this.consume('-')) value = finite(value.minus(this.product()));
      else return value;
    }
  }

  private product(): Decimal {
    let value = this.signed();
    while (true) {
      if (this.consume('*')) value = finite(value.times(this.signed()));
      else if (this.consume('/')) {
        const divisor = this.signed();
        if (divisor.isZero()) return divideByZero();
        value = finite(value.div(divisor));
      } else if (this.current().value === '(' || this.current().type === 'name') {
        value = finite(value.times(this.signed()));
      } else return value;
    }
  }

  private signed(): Decimal {
    if (this.consume('+')) return this.signed();
    if (this.consume('-')) return this.signed().negated();
    const base = this.postfix();
    if (!this.consume('^')) return base;
    const exponent = this.signed();
    if (base.isZero() && exponent.lt(0)) return divideByZero();
    if (exponent.abs().gt(10000000)) return outsideRange();
    if (base.lt(0) && !exponent.isInteger()) return outsideDomain();
    return finite(base.pow(exponent));
  }

  private postfix(): Decimal {
    let value = this.primary();
    while (true) {
      if (this.consume('!')) value = factorial(value);
      else if (this.consume('%')) value = value.div(100);
      else return value;
    }
  }

  private primary(): Decimal {
    const token = this.current();
    if (token.type === 'number') {
      this.position++;
      const exponent = token.value.split('e')[1];
      if (exponent && Math.abs(Number(exponent)) > 2300) return outsideRange();
      return finite(new D(token.value));
    }
    if (this.consume('(')) {
      const result = this.sum();
      this.expect(')');
      return result;
    }
    if (token.type !== 'name') return syntax();
    this.position++;
    const name = token.value;
    if (name === 'pi') return PI;
    if (name === 'e') return E;
    if (name === 'ans') {
      if (this.previous !== undefined) return finite(new D(this.previous));
      throw new FormulaError('参照できる前回の計算結果がありません');
    }
    if (!functions.has(name)) return syntax();
    this.expect('(');
    const argument = this.sum();
    this.expect(')');
    return finite(applyFunction(name, argument, this.angle));
  }
}

export function calculate(expression: string, angle: AngleMode = 'DEG', previous?: string): Calculation {
  if (!expression.trim()) return { status: 'empty' };
  if (expression.length > FORMULA_LIMIT) return { status: 'invalid', message: '式は 280 文字まで入力できます' };
  try {
    const result = new Parser(expression, angle, previous).evaluate();
    const absoluteZero = result.isZero() ? new D(0) : result;
    return { status: 'valid', value: absoluteZero.toString(), display: absoluteZero.toSignificantDigits(18).toString() };
  } catch (error) {
    return {
      status: 'invalid',
      message: error instanceof FormulaError ? error.message : '計算できる範囲を超えています',
    };
  }
}

export type HistoryEntry = {
  id: string;
  expression: string;
  value: string;
  display: string;
  angle: AngleMode;
  timestamp: number;
};
export type CalculatorData = {
  draft: string;
  angle: AngleMode;
  scientific: boolean;
  history: HistoryEntry[];
  selected: string | null;
};

const isAngle = (value: unknown): value is AngleMode => value === 'DEG' || value === 'RAD';
const isNumeral = (value: unknown) => typeof value === 'string' && value.length <= 74 &&
  /^-?\d+(?:\.\d+)?(?:e[+-]\d{1,4})?$/.test(value);

export const EMPTY_CALCULATOR: CalculatorData = {
  draft: '', angle: 'DEG', scientific: false, history: [], selected: null,
};

export function validateCalculator(value: unknown): value is CalculatorData {
  if (value === null || typeof value !== 'object') return false;
  const data = value as Partial<CalculatorData>;
  if (typeof data.draft !== 'string' || data.draft.length > FORMULA_LIMIT ||
    !isAngle(data.angle) || typeof data.scientific !== 'boolean' ||
    !Array.isArray(data.history) || data.history.length > 60 ||
    (data.selected !== null && typeof data.selected !== 'string')) return false;

  const ids = new Set<string>();
  for (const row of data.history) {
    if (!row || typeof row !== 'object' ||
      typeof row.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(row.id) || ids.has(row.id) ||
      typeof row.expression !== 'string' || !row.expression || row.expression.length > FORMULA_LIMIT ||
      !isNumeral(row.value) || !isNumeral(row.display) || !isAngle(row.angle) ||
      !Number.isFinite(row.timestamp) || row.timestamp < 0 || row.timestamp > 8640000000000000) return false;
    ids.add(row.id);
  }
  return data.selected === null || ids.has(data.selected);
}
