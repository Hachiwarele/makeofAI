import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, Clipboard, Delete, History, NotebookPen, RotateCcw } from 'lucide-react';
import { copyText, notify, playSound, saveToolNote, useStored } from '../state';
import { calculate, EMPTY_CALCULATOR, FORMULA_LIMIT, type AngleMode, type HistoryEntry } from './formula';
import './maths.css';

type Key = { label: string; token?: string; spoken?: string; action?: 'clear' | 'delete' | 'equal'; kind?: string };
const scienceKeys: Key[] = [
  { label: 'sin', token: 'sin(' }, { label: 'cos', token: 'cos(' },
  { label: 'tan', token: 'tan(' }, { label: 'π', spoken: '円周率' },
  { label: 'ln', token: 'ln(', spoken: '自然対数' },
  { label: 'log', token: 'log(', spoken: '常用対数' },
  { label: '√', token: '√(', spoken: '平方根' },
  { label: 'xʸ', token: '^', spoken: '累乗' },
  { label: 'asin', token: 'asin(', spoken: '逆正弦' },
  { label: 'acos', token: 'acos(', spoken: '逆余弦' },
  { label: 'atan', token: 'atan(', spoken: '逆正接' },
  { label: 'e', spoken: 'ネイピア数' },
  { label: 'abs', token: 'abs(', spoken: '絶対値' },
  { label: 'exp', token: 'exp(', spoken: '指数関数' },
  { label: 'x!', token: '!', spoken: '階乗' },
  { label: 'Ans', spoken: '前回の結果' },
];
const mainKeys: Key[] = [
  { label: 'AC', action: 'clear', spoken: '式をクリア', kind: 'function' },
  { label: '(', spoken: '開きかっこ', kind: 'function' },
  { label: ')', spoken: '閉じかっこ', kind: 'function' },
  { label: 'DEL', action: 'delete', spoken: '1文字削除', kind: 'function' },
  { label: '7' }, { label: '8' }, { label: '9' }, { label: '÷', spoken: '割る', kind: 'operator' },
  { label: '4' }, { label: '5' }, { label: '6' }, { label: '×', spoken: '掛ける', kind: 'operator' },
  { label: '1' }, { label: '2' }, { label: '3' }, { label: '−', spoken: '引く', kind: 'operator' },
  { label: '%', spoken: 'パーセント', kind: 'function' },
  { label: '0' }, { label: '.', spoken: '小数点' }, { label: '+', spoken: '足す', kind: 'operator' },
  { label: '=', action: 'equal', spoken: '計算する', kind: 'equal' },
];

export default function Calculator() {
  const [data, setData] = useStored('calculator', EMPTY_CALCULATOR);
  const [errorVisible, setErrorVisible] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const rememberedSelection = useRef<{ start: number; end: number } | null>(null);
  const copyTimeout = useRef<number | undefined>(undefined);
  const last = data.history[0];
  const selected = data.history.find((entry) => entry.id === data.selected);
  const result = useMemo(() => selected ? { status: 'valid' as const, value: selected.value, display: selected.display } :
    calculate(data.draft, data.angle, last?.value), [data.draft, data.angle, last?.value, selected]);

  useEffect(() => () => window.clearTimeout(copyTimeout.current), []);

  useLayoutEffect(() => {
    if (pendingCaret.current !== null && input.current) {
      input.current.setSelectionRange(pendingCaret.current, pendingCaret.current);
      rememberedSelection.current = { start: pendingCaret.current, end: pendingCaret.current };
      pendingCaret.current = null;
    }
  }, [data.draft, data.selected]);

  function setDraft(draft: string, caret?: number) {
    if (draft.length > FORMULA_LIMIT) return;
    if (caret !== undefined) pendingCaret.current = caret;
    setErrorVisible(false);
    setData((current) => ({ ...current, draft, selected: null }));
  }

  function compute() {
    if (result.status !== 'valid') {
      setErrorVisible(true);
      return;
    }
    if (selected) return;
    const time = Date.now();
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    const id = time.toString(36) + '-' + Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    const entry: HistoryEntry = {
      id, expression: data.draft, value: result.value, display: result.display, angle: data.angle, timestamp: time,
    };
    setData((current) => ({ ...current, history: [entry, ...current.history].slice(0, 60), selected: entry.id }));
    setErrorVisible(false);
    playSound('tick');
  }

  function applyKey(key: Key) {
    if (key.action === 'equal') {
      compute();
      return;
    }
    playSound('tick');
    if (key.action === 'clear') {
      setDraft('', 0);
      return;
    }
    const selection = rememberedSelection.current;
    const start = selection?.start ?? data.draft.length;
    const end = selection?.end ?? data.draft.length;
    if (key.action === 'delete') {
      const left = Math.max(0, start - (start === end ? 1 : 0));
      setDraft(data.draft.slice(0, left) + data.draft.slice(end), left);
      return;
    }
    const token = key.token ?? key.label;
    if (selected) {
      const continuation = /^[-+−×÷*/^!%]/.test(token);
      const updated = (continuation ? selected.value : '') + token;
      setDraft(updated, updated.length);
      return;
    }
    setDraft(data.draft.slice(0, start) + token + data.draft.slice(end), start + token.length);
  }

  function handleInputKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === '=') {
      event.preventDefault();
      compute();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setDraft('', 0);
    }
  }

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const active = event.target;
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing ||
        (active instanceof HTMLElement && active.closest('input, textarea, select, [contenteditable], dialog'))) return;
      if (/^[0-9.+\-*/^()%!]$/.test(event.key)) {
        event.preventDefault();
        applyKey({ label: event.key });
      } else if (event.key === '=' || (event.key === 'Enter' &&
        !(active instanceof HTMLElement && active.closest('button, a, [role="button"]')))) {
        event.preventDefault();
        compute();
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        applyKey({ label: 'DEL', action: 'delete' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function mode(angle: AngleMode) {
    setErrorVisible(false);
    setData((current) => ({ ...current, angle, selected: null }));
  }

  async function copyResult() {
    if (result.status !== 'valid') return;
    const copiedNow = await copyText(result.display);
    if (!copiedNow) {
      notify('結果をコピーできませんでした');
      return;
    }
    setCopied(true);
    notify('計算結果をコピーしました');
    window.clearTimeout(copyTimeout.current);
    copyTimeout.current = window.setTimeout(() => setCopied(false), 1500);
  }

  function sendResult() {
    if (result.status !== 'valid') return;
    void saveToolNote('計算結果', data.draft.trim() + ' = ' + result.display);
  }

  function chooseHistory(entry: HistoryEntry) {
    setErrorVisible(false);
    pendingCaret.current = entry.expression.length;
    setData((current) => ({ ...current, draft: entry.expression, angle: entry.angle, selected: entry.id }));
  }

  function rememberSelection() {
    const field = input.current;
    if (field) rememberedSelection.current = {
      start: field.selectionStart ?? field.value.length, end: field.selectionEnd ?? field.value.length,
    };
  }

  function renderKey(key: Key) {
    return <button
      key={key.label}
      type="button"
      className={'math-key math-key--' + (key.kind ?? 'number')}
      aria-label={key.spoken}
      onPointerDown={(event) => {
        if (document.activeElement === input.current) {
          rememberSelection();
          event.preventDefault();
        }
      }}
      onClick={() => applyKey(key)}
    >
      {key.action === 'delete' ? <Delete size={20} aria-hidden="true" /> : key.label}
    </button>;
  }

  return <section className="app-view math-view" aria-labelledby="calc-title">
    <header className="math-titleline">
      <h1 className="app-title" id="calc-title">電卓</h1>
      <div className="math-mode" role="group" aria-label="電卓モード">
        <button type="button" aria-pressed={!data.scientific}
          onClick={() => setData((current) => ({ ...current, scientific: false }))}>標準</button>
        <button type="button" aria-pressed={data.scientific}
          onClick={() => setData((current) => ({ ...current, scientific: true }))}>関数</button>
      </div>
    </header>
    <div className="math-calc-layout">
      <article className="math-instrument" aria-label="電卓の操作">
        <div className="math-readout">
          <div className="math-meter-head">
            <label htmlFor="calculator-expression">計算式</label>
            {data.scientific && <div className="math-angular" role="group" aria-label="角度の単位">
              <button type="button" aria-pressed={data.angle === 'DEG'} onClick={() => mode('DEG')}>DEG</button>
              <button type="button" aria-pressed={data.angle === 'RAD'} onClick={() => mode('RAD')}>RAD</button>
            </div>}
          </div>
          <input id="calculator-expression" ref={input} className="math-expression"
            type="text" autoComplete="off" spellCheck={false} autoCapitalize="off" autoCorrect="off"
            maxLength={FORMULA_LIMIT} placeholder="0" value={data.draft}
            onChange={(event) => { rememberSelection(); setDraft(event.currentTarget.value); }}
            onSelect={rememberSelection} onKeyDown={handleInputKey} />
          <div className="math-result-line">
            {errorVisible && result.status === 'invalid'
              ? <p className="math-error" role="alert">{result.message}</p>
              : <output className="math-result" htmlFor="calculator-expression" aria-label="計算結果">
                <span key={selected?.id ?? 'preview'} className={selected ? 'math-result-final' : ''}>
                  {result.status === 'valid' ? result.display : result.status === 'empty' ? '0' : '—'}
                </span>
              </output>}
          </div>
        </div>
        <div className="math-quick-actions">
          <button type="button" disabled={result.status !== 'valid'} onClick={() => void copyResult()}>
            {copied ? <Check size={15} aria-hidden="true" /> : <Clipboard size={15} aria-hidden="true" />}
            結果をコピー
          </button>
          <button type="button" disabled={result.status !== 'valid'} onClick={sendResult}>
            <NotebookPen size={15} aria-hidden="true" />メモに保存
          </button>
        </div>
        <div className="math-deck">
          {data.scientific && <div className="math-keyboard math-keyboard--science" aria-label="関数キー">
            {scienceKeys.map(renderKey)}
          </div>}
          <div className="math-keyboard" aria-label="数値と演算キー">
            {mainKeys.map(renderKey)}
          </div>
        </div>
      </article>
      <section className="math-history" aria-labelledby="calculator-history">
        <div className="math-history-head">
          <h2 id="calculator-history"><History size={18} aria-hidden="true" />計算履歴</h2>
          {data.history.length > 0 && !clearing && <button type="button" className="math-icon-button"
            aria-label="履歴を消去" title="履歴を消去" onClick={() => setClearing(true)}>
            <RotateCcw size={16} aria-hidden="true" />
          </button>}
        </div>
        {clearing && <div className="math-clear-history">
          <p>計算履歴を消去しますか？</p>
          <button type="button" onClick={() => {
            setData((current) => ({ ...current, history: [], selected: null }));
            setClearing(false);
            notify('計算履歴を消去しました');
          }}>消去</button>
          <button type="button" onClick={() => setClearing(false)}>キャンセル</button>
        </div>}
        {data.history.length ? <ol className="math-history-list">
          {data.history.map((entry) => <li key={entry.id}>
            <button type="button" className="math-history-entry" onClick={() => chooseHistory(entry)}>
              <span className="math-history-expression">{entry.expression}</span>
              <strong>{entry.display}</strong>
            </button>
          </li>)}
        </ol> : <p className="math-history-empty">確定した計算結果がここに残ります。</p>}
      </section>
    </div>
  </section>;
}
