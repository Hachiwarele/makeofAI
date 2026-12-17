const tools = [
  { id: 'timer', label: 'タイマー', detail: '複数の残り時間を管理', path: 'M12 7v5l3 2M9 2h6M12 2v2M19 5l1 1M20 13a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z' },
  { id: 'world', label: '世界時計', detail: '時差と昼夜を確認', path: 'M3 12h18m-18 0a9 9 0 1 0 18 0 9 9 0 0 0-18 0Zm9-9c5 5 5 13 0 18-5-5-5-13 0-18Z' },
  { id: 'notes', label: 'メモ', detail: 'すぐに書き留める', path: 'M6 3h10l3 3v15H6zm3 8h7m-7 4h7m-7 3h4' },
  { id: 'calendar', label: 'カレンダー', detail: '予定を俯瞰する', path: 'M4 6h16v15H4zm0 5h16M8 3v5m8-5v5m-8 7h2m3 0h2m-7 3h2' },
  { id: 'calculator', label: '電卓', detail: '計算式と履歴', path: 'M6 3h12v18H6zm3 4h6m-6 5h1m4 0h1m-6 4h1m4 0h1' },
  { id: 'stopwatch', label: 'ストップウォッチ', detail: '経過時間とラップ', path: 'M9 3h6m-3 0v2m6 1 2 2m-8 2v4m7.5-.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z' },
  { id: 'convert', label: '単位変換', detail: 'その場で換算', path: 'M4 8h15m-4-4 4 4-4 4m5 4H5m4-4-4 4 4 4' },
  { id: 'random', label: 'ランダム', detail: '順番や選択肢を決める', path: 'M5 5h14v14H5zm3.5 3.5h.01m7 0h.01m-3.5 3.5h.01m-3.5 3.5h.01m7 0h.01' },
];

const directions = {
  instrument: { label: '計器卓', summary: '時刻・ランチャー・今日の情報をひと目で確認する。' },
  optical: { label: '光学スタック', summary: '一つのアプリに集中し、必要なときに層を呼び出す。' },
  orbit: { label: '工具の軌道', summary: '工具を回し、手元に引き寄せて使う。' },
};

const query = new URLSearchParams(location.search);
const requested = query.get('concept');
const direction = Object.hasOwn(directions, requested) ? requested : 'instrument';
const timeFormat = new Intl.DateTimeFormat('ja-JP', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tokyo', hourCycle: 'h23' });
const dateFormat = new Intl.DateTimeFormat('ja-JP', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'Asia/Tokyo' });
const liveTime = () => query.has('capture') ? new Date('2026-07-28T01:09:34Z') : new Date();

const surface = document.querySelector('#prototype');
let active = 0;
let timerEnd = null;
let minutes = 5;
let expanded = direction === 'instrument';
let orbitStart = null;
const icon = (tool) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${tool.path}"/></svg>`;
const toolButton = (tool, index, style = '') => `<button type="button" class="tool-button ${style}" data-tool="${index}" aria-pressed="${active === index}">
  ${icon(tool)}<span>${tool.label}</span></button>`;

document.body.classList.add(direction);
document.querySelector(`[data-concept="${direction}"]`).setAttribute('aria-current', 'page');

function dial() {
  const ticks = Array.from({ length: 60 }, (_, index) => {
    const strong = index % 5 === 0;
    return `<line class="${strong ? 'tick-major' : 'tick-minor'}" x1="150" y1="20" x2="150" y2="${strong ? 31 : 26}" transform="rotate(${index * 6} 150 150)"/>`;
  }).join('');
  return `<svg viewBox="0 0 300 300" class="dial" role="img" aria-label="アナログ時計">
    <defs><radialGradient id="face" cx=".37" cy=".27"><stop stop-color="#272b2e"/><stop offset="1" stop-color="#101114"/></radialGradient></defs>
    <circle cx="150" cy="150" r="148" fill="url(#face)" stroke="#46494c" stroke-width="1"/>
    <circle cx="150" cy="150" r="141" fill="none" stroke="#32363b" stroke-width="1"/>
    <circle cx="150" cy="150" r="109" fill="none" stroke="#25292e" stroke-width="1"/>
    <path d="M150 9a141 141 0 0 1 122 70" fill="none" stroke="var(--accent)" stroke-width="1.5"/>
    ${ticks}
    <g class="dial-labels"><text x="150" y="53">12</text><text x="246" y="154">3</text><text x="150" y="251">6</text><text x="54" y="154">9</text></g>
    <circle cx="150" cy="150" r="46" fill="none" stroke="#3a3d42"/>
    <path data-hand="hour" d="M150 153V91" stroke="#e8e6dd" stroke-width="4" stroke-linecap="round"/>
    <path data-hand="minute" d="M150 153V66" stroke="#e8e6dd" stroke-width="2" stroke-linecap="round"/>
    <path data-hand="second" d="M150 178V35" stroke="var(--accent)" stroke-width="1.2"/>
    <circle cx="150" cy="150" r="5" fill="var(--accent)"/>
    <circle cx="150" cy="150" r="2" fill="#181a20"/>
  </svg>`;
}

function toolPanel() {
  const tool = tools[active];
  return `<section class="active-tool" aria-label="${tool.label}">
    <div class="chosen"><span class="chosen-icon">${icon(tool)}</span><div><h2>${tool.label}</h2><p>${tool.detail}</p></div></div>
    ${tool.id === 'timer' ? `<div class="timer-control">
      <output id="timer-value">05:00</output>
      <div class="timer-adjust">
        <button type="button" data-action="less" aria-label="1分減らす">−</button>
        <button type="button" data-action="start">${timerEnd ? 'リセット' : '開始'}</button>
        <button type="button" data-action="more" aria-label="1分足す">+</button>
      </div>
    </div>` : '<p class="study-note">設計プレビュー</p>'}
  </section>`;
}

function clockTime() {
  return '<div class="current-time"><time></time><p class="current-date"></p></div>';
}

function instrument() {
  return `<section class="instrument-layout" aria-label="計器卓">
    <aside class="launcher" aria-label="アプリ">${tools.map((tool, index) => toolButton(tool, index)).join('')}</aside>
    <section class="instrument-center"><h1>ホーム</h1>
      <div class="clock-stage">${dial()}</div>
      ${clockTime()}
    </section>
    <aside class="instrument-side">
      ${toolPanel()}
      <section class="agenda"><h2>今日の予定</h2><p><time>14:00</time> 図書館</p><p><time>18:30</time> 散歩</p></section>
    </aside>
  </section>`;
}

function optical() {
  return `<section class="optical-layout" aria-label="光学スタック">
    <header class="optical-clock"><h1>ホーム</h1>${clockTime()}</header>
    <div class="optical-center">
      ${toolPanel()}
      <button type="button" class="layer-toggle" data-action="toggle" aria-expanded="${expanded}">アプリを${expanded ? '閉じる' : '開く'}</button>
    </div>
    <div class="optical-library" ${expanded ? '' : 'hidden'} aria-label="アプリ">
      ${tools.map((tool, index) => toolButton(tool, index)).join('')}
    </div>
  </section>`;
}

function orbit() {
  return `<section class="orbital-layout" aria-label="工具の軌道">
    <header class="orbit-header"><h1>ホーム</h1>${clockTime()}</header>
    <div class="orbit-stage" aria-label="アプリ選択">
      <div class="orbit-ring ring-one"></div><div class="orbit-ring ring-two"></div><div class="orbit-ring ring-three"></div>
      <div class="satellites">${tools.map((tool, index) => {
        const radians = (index - active) * Math.PI / 4 - Math.PI / 2;
        return `<div class="satellite" style="--x:${Math.cos(radians)};--y:${Math.sin(radians)}">${toolButton(tool, index)}</div>`;
      }).join('')}</div>
      ${toolPanel()}
    </div>
    <div class="orbit-controls" aria-label="軌道操作"><button data-action="previous" type="button" aria-label="前のアプリ">←</button><button data-action="next" type="button" aria-label="次のアプリ">→</button></div>
  </section>`;
}

function render(focus) {
  surface.innerHTML = `<div class="prototype-heading"><div><p>デザイン比較</p><h2>${directions[direction].label}</h2></div><p>${directions[direction].summary}</p></div>` +
    { instrument, optical, orbit }[direction]();
  tick();
  if (focus) surface.querySelector(focus)?.focus({ preventScroll: true });
}

function tick() {
  const now = liveTime();
  const formatted = timeFormat.format(now);
  const clock = surface.querySelector('.current-time time');
  clock.textContent = formatted;
  clock.dateTime = now.toISOString();
  surface.querySelector('.current-date').textContent = dateFormat.format(now);
  const [hours, mins] = formatted.split(':').map(Number);
  for (const [hand, angle] of Object.entries({
    hour: (hours % 12) * 30 + mins / 2, minute: mins * 6, second: now.getUTCSeconds() * 6,
  })) {
    surface.querySelector(`[data-hand="${hand}"]`)?.setAttribute('transform', `rotate(${angle} 150 150)`);
  }
  const remain = timerEnd ? Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000)) : minutes * 60;
  const output = surface.querySelector('#timer-value');
  if (output) output.textContent = [Math.floor(remain / 60), remain % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

function select(index, focus) {
  active = (index + tools.length) % tools.length;
  render(focus);
}

surface.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.tool !== undefined) {
    select(Number(button.dataset.tool), `[data-tool="${button.dataset.tool}"]`);
    return;
  }
  switch (button.dataset.action) {
    case 'toggle':
      expanded = !expanded;
      render('[data-action="toggle"]');
      break;
    case 'previous':
      select(active - 1, '[data-action="previous"]');
      break;
    case 'next':
      select(active + 1, '[data-action="next"]');
      break;
    case 'less':
      if (!timerEnd) minutes = Math.max(1, minutes - 1);
      tick();
      break;
    case 'more':
      if (!timerEnd) minutes = Math.min(99, minutes + 1);
      tick();
      break;
    case 'start':
      timerEnd = timerEnd ? null : Date.now() + minutes * 60000;
      render('[data-action="start"]');
      break;
  }
});
surface.addEventListener('pointermove', (event) => {
  const optical = event.target.closest('.optical-layout');
  if (!optical) return;
  const rect = optical.getBoundingClientRect();
  optical.style.setProperty('--light-x', ((event.clientX - rect.x) / rect.width * 100) + '%');
  optical.style.setProperty('--light-y', ((event.clientY - rect.y) / rect.height * 100) + '%');
});
surface.addEventListener('pointerdown', (event) => {
  if (event.target.closest('.orbit-stage') && !event.target.closest('button')) orbitStart = event.clientX;
});
window.addEventListener('pointerup', (event) => {
  if (orbitStart === null) return;
  const shift = event.clientX - orbitStart;
  orbitStart = null;
  if (Math.abs(shift) > 32) select(active + (shift < 0 ? 1 : -1));
});
render();
setInterval(tick, 250);
