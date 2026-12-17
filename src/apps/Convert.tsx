import { useMemo } from 'react';
import {
  ArrowDownUp, ArrowLeftRight, ArrowUpRight, ChevronDown, Clipboard, Clock3, Database, Droplets,
  Gauge, Ruler, Share2, Square, Thermometer, Weight,
} from 'lucide-react';
import { copyText, notify, playSound, useStored } from '../state';
import {
  convertNumeric, defaultConversion, INITIAL_CONVERSION, signFlip, UNIT_CATEGORIES, UNIT_INPUT_LIMIT,
  type CategoryId, type ConversionEntry,
} from './unitModel';
import './maths.css';

const categoryIcons = {
  length: Ruler, mass: Weight, temperature: Thermometer, area: Square, volume: Droplets,
  speed: Gauge, time: Clock3, data: Database,
};

export default function Convert() {
  const [data, setData] = useStored('conversion', INITIAL_CONVERSION);
  const current = data.entries[data.category] ?? defaultConversion(data.category);
  const category = UNIT_CATEGORIES[data.category];
  const source = category.units.find((item) => item.id === current.from) ?? category.units[0];
  const target = category.units.find((item) => item.id === current.to) ?? category.units[1];
  const { from, to, input } = current;
  const { result, comparisons } = useMemo(() => ({
    result: convertNumeric(data.category, from, to, input),
    comparisons: category.units.map((unit) => ({ unit, value: convertNumeric(data.category, from, unit.id, input) })),
  }), [data.category, category.units, from, to, input]);

  function update(fields: Partial<ConversionEntry>) {
    setData((previous) => {
      const entry = previous.entries[previous.category] ?? defaultConversion(previous.category);
      return { ...previous, entries: { ...previous.entries, [previous.category]: { ...entry, ...fields } } };
    });
  }

  function switchCategory(next: CategoryId) {
    playSound('tick');
    setData((previous) => ({ ...previous, category: next }));
  }

  function swap() {
    playSound('tick');
    update({
      from: to,
      to: from,
      input: result.status === 'valid' ? result.value : input,
    });
  }

  async function copy(share = false) {
    if (result.status !== 'valid') return;
    const value = result.display + ' ' + target.symbol;
    if (share && typeof navigator.share === 'function') {
      try {
        await navigator.share({ text: input + ' ' + source.symbol + ' = ' + value });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
      }
    }
    const copied = await copyText(value);
    notify(copied ? '換算結果をコピーしました' : '結果をコピーできませんでした');
  }

  return <section className="app-view math-view" aria-labelledby="conversion-title">
    <header className="math-titleline">
      <h1 className="app-title" id="conversion-title">単位変換</h1>
    </header>
    <div className="unit-workbench">
      <nav className="unit-categories" aria-label="換算する量">
        {(Object.keys(UNIT_CATEGORIES) as CategoryId[]).map((id) => {
          const Icon = categoryIcons[id];
          return <button key={id} type="button" aria-pressed={data.category === id}
            onClick={() => switchCategory(id)}>
            <Icon size={18} strokeWidth={1.7} aria-hidden="true" />{UNIT_CATEGORIES[id].name}
          </button>;
        })}
      </nav>
      <div className="unit-workbench-main">
        <div className="unit-console">
          <div className="unit-fields">
            <div className="unit-field">
              <label htmlFor="unit-source-select">変換元</label>
              <div className="unit-select-frame">
                <select id="unit-source-select" value={from} onChange={(event) => update({ from: event.currentTarget.value })}>
                  {category.units.map((item) => <option value={item.id} key={item.id}>
                    {item.name}（{item.symbol}）
                  </option>)}
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </div>
              <div className="unit-value-field">
                <input type="text" inputMode="decimal" autoComplete="off" spellCheck={false}
                  id="unit-source-value" aria-label="変換する数値" placeholder="0"
                  aria-invalid={result.status === 'invalid' || undefined}
                  maxLength={UNIT_INPUT_LIMIT} value={input}
                  onChange={(event) => update({ input: event.currentTarget.value })} />
                <button type="button" className="math-icon-button unit-sign" aria-label="正負を反転"
                  onClick={() => update({ input: signFlip(input).slice(0, UNIT_INPUT_LIMIT) })}>±</button>
              </div>
            </div>
            <button type="button" className="math-icon-button unit-swap" aria-label="変換元と変換先を入れ替える"
              title="変換元と変換先を入れ替える" onClick={swap}>
              <ArrowLeftRight className="unit-swap-wide" size={20} aria-hidden="true" />
              <ArrowDownUp className="unit-swap-narrow" size={20} aria-hidden="true" />
            </button>
            <div className="unit-field unit-field--target">
              <label htmlFor="unit-target-select">変換先</label>
              <div className="unit-select-frame">
                <select id="unit-target-select" value={to} onChange={(event) => update({ to: event.currentTarget.value })}>
                  {category.units.map((item) => <option value={item.id} key={item.id}>
                    {item.name}（{item.symbol}）
                  </option>)}
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </div>
              <div className="unit-value-field unit-value-output">
                <output htmlFor="unit-source-value unit-source-select unit-target-select" aria-label="換算結果">
                  {result.status === 'valid' ? (result.rounded ? '≈ ' : '') + result.display : '—'}
                </output>
                <span className="unit-result-symbol">{target.symbol}</span>
              </div>
            </div>
          </div>
          <div className="math-quick-actions unit-actions">
            {result.status === 'invalid' && <p className="math-error" role="alert">{result.message}</p>}
            <button type="button" disabled={result.status !== 'valid'} onClick={() => void copy()}>
              <Clipboard size={15} aria-hidden="true" />結果をコピー
            </button>
            <button type="button" disabled={result.status !== 'valid'} onClick={() => void copy(true)}>
              <Share2 size={15} aria-hidden="true" />共有
            </button>
          </div>
        </div>
        <section className="unit-comparisons" aria-labelledby="unit-options">
          <h2 id="unit-options">ほかの単位</h2>
          <ul>
            {comparisons.filter(({ unit }) => unit.id !== from && unit.id !== to).map(({ unit, value }) => <li key={unit.id}>
              <button type="button" onClick={() => update({ to: unit.id })}
                aria-label={unit.name + 'を変換先にする'}>
                <span>{unit.name}<small>{unit.symbol}</small></span>
                <strong>{value.status === 'valid' ? (value.rounded ? '≈ ' : '') + value.display : '—'}</strong>
                <ArrowUpRight size={16} strokeWidth={1.6} aria-hidden="true" />
              </button>
            </li>)}
          </ul>
        </section>
      </div>
    </div>
  </section>;
}
