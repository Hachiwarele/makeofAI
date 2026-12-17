import assert from 'node:assert/strict';
import test from 'node:test';
import { calculate, EMPTY_CALCULATOR, validateCalculator } from '../src/apps/formula.ts';
import { convertNumeric, INITIAL_CONVERSION, signFlip, validateConversion } from '../src/apps/unitModel.ts';

function answer(expression, expected, angle, ans) {
  const actual = calculate(expression, angle, ans);
  assert.equal(actual.status, 'valid', expression);
  assert.equal(actual.display, expected, expression);
}

test('calculator performs decimal arithmetic with parentheses and precedence', () => {
  answer('0.1 + 0.2', '0.3');
  answer('（１＋２） × ３ ÷ ４', '2.25');
  answer('3-2×4', '-5');
  answer('2^3^2', '512');
  answer('-2^2', '-4');
  answer('2^-2', '0.25');
  answer('3(5+1)', '18');
  answer('1e-6 * 4e+4', '0.04');
});

test('calculator supports angles, constants, functions, percentage and the previous result', () => {
  answer('sin(30)+cos(60)', '1');
  answer('tan(−45)', '-1');
  answer('asin(1)', '90');
  answer('sin(π)', '0', 'RAD');
  answer('cos(π)', '-1', 'RAD');
  answer('ln(e)+log(100)', '3');
  answer('√(4)+cbrt(-27)+abs(-1)', '0');
  answer('5!×10%', '12');
  answer('Ans / 3', '0.1', 'RAD', '0.3');
});

test('calculator rejects malformed input, unsupported domains and overly large expressions', () => {
  for (const expression of [
    '1/0', '0^-1', '2 e 3', 'alert(1)', '2/*3', 'sqrt(-1)', 'ln(0)',
    'exponent(10)', 'tan(90)', 'sin(', '0.5!', '201!', '1e-3000', '1e3000', '2^-1e200',
    'Ans', '-'.repeat(281),
  ]) assert.equal(calculate(expression).status, 'invalid', expression);
  assert.equal(calculate(' ').status, 'empty');
});

test('conversion uses defined lengths, culinary measures, durations and decimal/binary capacities', () => {
  function expected(category, from, to, input, output) {
    const converted = convertNumeric(category, from, to, input);
    assert.equal(converted.status, 'valid', category);
    assert.equal(converted.display, output, category);
  }
  expected('length', 'in', 'cm', '1', '2.54');
  expected('length', 'm', 'km', '１２,３４５．６', '12.3456');
  expected('mass', 'lb', 'kg', '2', '0.90718474');
  expected('volume', 'cup-jp', 'ml', '1.5', '300');
  expected('volume', 'gal-us', 'l', '1', '3.785411784');
  expected('area', 'm2', 'tsubo', '400', '121');
  expected('speed', 'kmh', 'ms', '36', '10');
  expected('time', 'week', 'h', '1', '168');
  expected('data', 'gb', 'mb', '1', '1000');
  expected('data', 'gib', 'mib', '1', '1024');
});

test('conversion handles affine temperature, signs, invalid values and incomplete input', () => {
  assert.equal(convertNumeric('temperature', 'f', 'k', '-459.67').display, '0');
  assert.equal(convertNumeric('temperature', 'c', 'f', '-40').display, '-40');
  assert.equal(convertNumeric('temperature', 'c', 'f', '100').display, '212');
  for (const [category, from, to, input] of [
    ['temperature', 'k', 'c', '-1'], ['length', 'm', 'kg', '1'], ['length', 'm', 'ft', '1,2'],
    ['length', 'm', 'ft', 'one'], ['length', 'm', 'km', '1e-900'],
  ]) assert.equal(convertNumeric(category, from, to, input).status, 'invalid');
  assert.equal(convertNumeric('temperature', 'c', 'f', '-').status, 'empty');
  assert.equal(signFlip('−40'), '40');
  assert.equal(signFlip('12.5'), '-12.5');
  assert.equal(convertNumeric('length', 'm', 'ft', '1').rounded, true);
});

test('stored math configurations reject malformed data from backups', () => {
  assert.equal(validateCalculator(EMPTY_CALCULATOR), true);
  assert.equal(validateCalculator({ ...EMPTY_CALCULATOR, angle: 'turn' }), false);
  assert.equal(validateCalculator({ ...EMPTY_CALCULATOR, selected: 'unknown' }), false);
  assert.equal(validateCalculator({ ...EMPTY_CALCULATOR, history: [null] }), false);
  assert.equal(validateConversion(INITIAL_CONVERSION), true);
  assert.equal(validateConversion({ category: 'constructor', entries: {} }), false);
  assert.equal(validateConversion({ category: 'mass', entries: { mass: { from: 'm', to: 'g', input: '1' } } }), false);
});
