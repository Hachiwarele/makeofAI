import {
  PLACES, FILTERS, MAX_BACKUP, MAX_DATE, MIN_DATE,
  dateLabel, dueStatus, intervalLabel, nextDue, scheduled, weekBounds,
} from './model.js';

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escape = (value) => String(value).replace(/[&<>"']/g, (character) => entities[character]);
export const icon = (name) => '<span class="icon i-' + name + '" aria-hidden="true"></span>';
const heading = (title, subtitle, id = '') =>
  '<header class="page-heading"><h1' + (id ? ' id="' + id + '"' : '') + '>' + title + '</h1><p>' + subtitle + '</p></header>';

export function scheduleView(state, today) {
  const { start, end } = weekBounds(today);
  const counts = { overdue: 0, week: 0 };
  const locationCounts = new Map();
  for (const item of state.items) {
    const due = nextDue(item);
    if (due < today) counts.overdue++;
    else if (due <= end) counts.week++;
    locationCounts.set(item.place, (locationCounts.get(item.place) ?? 0) + 1);
  }
  const weekText = dateLabel(start) + '〜' + dateLabel(end);
  return `
    <header class="hero">
      <div class="hero-picture"></div>
      <div class="hero-content">
        <span class="hero-rule" aria-hidden="true"></span>
        <h1>家の手入れ</h1>
        <p>掃除、交換、点検。<br class="hero-break"> 次の予定と前回の記録をひとつに。</p>
      </div>
    </header>
    ${state.mode === 'sample' ? `
      <div class="sample-note">
        <span>${icon('info')}<span>見本の手入れ帖を表示しています</span></span>
        <button type="button" class="text-button" data-action="start">自分の手入れ帖を始める ${icon('arrow')}</button>
      </div>` : ''}
    <div class="schedule-layout">
      <section class="schedule-list" aria-labelledby="schedule-heading">
        <header class="section-heading">
          <h2 id="schedule-heading">手入れの予定</h2>
          <button class="text-button place-filter" type="button" data-action="clear-place" hidden><span id="place-label"></span>${icon('close')}</button>
        </header>
        <div class="list-tools">
          <div class="filters" role="group" aria-label="期限で絞り込む">
            ${FILTERS.map(([id, name]) =>
              `<button type="button" data-action="filter" data-filter="${id}" aria-pressed="false">${name}</button>`).join('')}
          </div>
          <button type="button" class="icon-button search-toggle" data-action="search" aria-label="予定を検索" aria-expanded="false" aria-controls="search-panel">${icon('search')}</button>
        </div>
        <div id="search-panel" class="search-panel" hidden>
          <label class="sr-only" for="search-query">名前・場所・メモを検索</label>
          <input id="search-query" type="search" placeholder="名前・場所・メモを検索" maxlength="120">
        </div>
        <p id="result-count" class="sr-only" aria-live="polite"></p>
        <div id="schedule-rows"></div>
      </section>
      <aside class="summary" aria-label="手入れの概要">
        <section class="summary-panel">
          <div class="summary-heading"><h2>今週の手入れ</h2>${icon('calendar')}</div>
          <p class="week-range">${weekText}</p>
          <div class="week-number"><strong>${counts.week}</strong><span>件の予定</span></div>
          <button class="overdue-link" type="button" data-action="overview-filter" data-filter="overdue">
            <span><span class="status-dot overdue"></span>期限を過ぎた手入れ</span>
            <span>${counts.overdue}件 ${icon('chevron')}</span>
          </button>
        </section>
        <section class="place-panel">
          <div class="summary-heading"><h2>場所別</h2><a href="#places" class="text-button mini-link">一覧 ${icon('arrow')}</a></div>
          ${Object.entries(PLACES).map(([key, item]) => {
            const count = locationCounts.get(key) ?? 0;
            return `<button class="location-line" type="button" data-action="place" data-place="${key}">
              <span>${icon(item.icon)}${item.name}</span><span>${count}件</span></button>`;
          }).join('')}
        </section>
      </aside>
    </div>`;
}

function empty(title, text, name = '', action = '', glyph = 'book') {
  return `<div class="empty"><span class="empty-icon">${icon(glyph)}</span>
    <h3>${title}</h3><p>${text}</p>
    ${action ? `<button class="button secondary" type="button" data-action="${action}">${name}</button>` : ''}
  </div>`;
}

export function scheduleRows(rows, state, today, isFiltered, limit) {
  if (!rows.length && !isFiltered && !state.items.length) {
    return empty('手入れの予定はまだありません', '次に掃除や交換をする日を登録しましょう。', '最初の手入れを追加', 'add');
  }
  if (!rows.length) {
    return empty('条件に合う予定はありません', '絞り込みを解除すると、すべての予定を確認できます。', '絞り込みを解除', 'clear', 'search');
  }
  return `<ul class="task-list">${rows.slice(0, limit).map(({ item, due }) => {
    const status = dueStatus(due, today);
    const name = escape(item.name);
    const date = dateLabel(due, due.slice(0, 4) === today.slice(0, 4) ? 'short' : 'full');
    const already = item.records.includes(today);
    return `<li class="task">
      <button class="task-check icon-button${already ? ' is-done' : ''}" type="button" data-action="${already ? 'detail' : 'complete'}" data-id="${item.id}" aria-label="${name}${already ? 'の今日の完了記録を確認' : 'の完了を記録'}">${icon('check')}</button>
      <button class="task-detail" type="button" data-action="detail" data-id="${item.id}">
        <span class="task-main"><strong>${name}</strong><small>${PLACES[item.place].name}<span class="meta-dot">・</span>${intervalLabel(item)}</small></span>
        <span class="task-date"><time datetime="${due}">${date}</time>${status.tone !== 'later' ? '<span class="task-status ' + status.tone + '">' + status.label + '</span>' : ''}</span>
        <span class="task-arrow">${icon('chevron')}</span>
      </button>
    </li>`;
  }).join('')}</ul>
    ${rows.length > limit ? '<button class="button secondary more" type="button" data-action="more-schedule">さらに表示</button>' : ''}`;
}

export function placesView(items, today) {
  return heading('場所別', '手入れする場所から、予定を探す。') + `
    <div class="location-grid">${Object.entries(PLACES).map(([key, item]) => {
      const rows = scheduled(items, today, { place: key });
      const first = rows[0];
      return `<button class="location-card" type="button" data-action="place" data-place="${key}">
        <span class="location-card-icon">${icon(item.icon)}</span>
        <span class="location-title"><strong>${item.name}</strong><span>${rows.length}件</span></span>
        <span class="location-next">${first ? '次の予定　' + dateLabel(first.due, first.due.slice(0, 4) === today.slice(0, 4) ? 'short' : 'full') + ' ・ ' + escape(first.item.name) : '予定なし'}</span>
        ${icon('arrow')}
      </button>`;
    }).join('')}</div>`;
}

export function historyView(rows, max, place, today) {
  const filtered = place === 'all' ? rows : rows.filter(({ item }) => item.place === place);
  const filters = `<span class="inline-field"><label for="history-place">場所</label><select id="history-place">
    <option value="all">すべての場所</option>${Object.entries(PLACES).map(([key, item]) =>
      `<option value="${key}" ${place === key ? 'selected' : ''}>${item.name}</option>`).join('')}
  </select></span>`;
  const title = heading('手入れの履歴', '完了した手入れを、新しい順に確認できます。');
  if (!rows.length) return title + empty('完了の記録はまだありません', '予定の左の丸から完了を記録できます。', '予定を確認', 'schedule', 'clock');
  return title + `<section class="history-body" aria-label="完了履歴"><div class="history-tools">${filters}
    <span class="muted">${filtered.length}件</span></div>
    ${filtered.length ? '<ul class="history-list">' + filtered.slice(0, max).map(({ item, date }) =>
      `<li><button type="button" data-action="detail" data-id="${item.id}" class="history-row">
        <span class="history-check">${icon('check')}</span><span class="history-name"><strong>${escape(item.name)}</strong><small>${PLACES[item.place].name}</small></span>
        <time datetime="${date}">${dateLabel(date, date.slice(0, 4) === today.slice(0, 4) ? 'short' : 'full')}</time>${icon('chevron')}
      </button></li>`).join('') + '</ul>' : empty('この場所には完了の記録がありません', '場所を切り替えると、ほかの記録を確認できます。', '', '', 'clock')}
    ${filtered.length > max ? '<button class="button secondary more" type="button" data-action="more-history">さらに表示</button>' : ''}
  </section>`;
}

export function dataView(state, records, badRaw) {
  return heading('データ管理', 'このブラウザに保存した予定と完了履歴を管理します。') + `
    <div class="data-layout">
      <section class="data-panel">
        <h2>${icon('download')}バックアップ</h2>
        <p>機種変更やブラウザのデータ消去に備え、ファイルを書き出して手元に保管できます。</p>
        <p class="data-count">予定 <strong>${state.items.length}</strong> 件<span>完了の記録 <strong>${records}</strong> 件</span></p>
        <button class="button secondary" type="button" data-action="export">${icon('download')}JSON を書き出す</button>
        ${badRaw ? '<button class="button secondary more" type="button" data-action="raw-export">読み取れないデータを保存</button>' : ''}
      </section>
      <section class="data-panel">
        <h2>${icon('upload')}バックアップから復元</h2>
        <p>手入れ帖で書き出した JSON（最大 ${MAX_BACKUP / 1024 / 1024} MB）を選び、内容を確認してから置き換えます。</p>
        <input id="backup-input" type="file" accept=".json,application/json" hidden>
        <button class="button secondary" type="button" data-action="choose-file">${icon('upload')}ファイルを選ぶ</button>
        <p class="form-error" id="import-error" role="alert" hidden></p>
      </section>
      <section class="data-panel">
        <h2>${icon('shield')}保存とオフライン</h2>
        <p>同じブラウザ・同じ URL で続きから使えます。予定と履歴は端末内に保存され、サーバーには送信されません。</p>
        <p>iPhone では Safari の共有メニューから「ホーム画面に追加」できます。端末間の移行にはバックアップを使ってください。</p>
      </section>
      <section class="data-panel">
        <h2>${icon('book')}見本を試す</h2>
        <p>掃除や交換の見本を表示します。現在の予定と履歴は置き換わります。</p>
        <button class="button secondary" type="button" data-action="show-samples">見本に切り替える</button>
      </section>
    </div>`;
}

export function dialogShell(title, content) {
  return `<header class="dialog-header"><h2 id="dialog-title">${title}</h2>
    <button class="icon-button" type="button" data-action="close" aria-label="閉じる">${icon('close')}</button>
  </header>${content}`;
}

const error = '<p class="form-error" id="dialog-error" role="alert" hidden></p>';
const cancel = '<button type="button" class="button secondary" data-action="close">キャンセル</button>';

export function editorView(item, today, sample) {
  const unit = item?.unit ?? 'months';
  return dialogShell(item ? '手入れを編集' : '手入れを追加', `
    <form id="edit-form">
      ${sample && !item ? '<p class="dialog-intro">登録すると、自分の手入れ帖が始まります。見本の項目は片付きます。</p>' : ''}
      <label>手入れの名前 <input name="name" placeholder="例：浴室の排水口を掃除" maxlength="72" value="${escape(item?.name ?? '')}" required autofocus></label>
      <div class="form-pair">
        <div class="form-field"><label for="edit-place">場所</label><select id="edit-place" name="place">${Object.entries(PLACES).map(([key, place]) =>
          `<option value="${key}" ${key === item?.place ? 'selected' : ''}>${place.name}</option>`).join('')}</select></div>
        ${item?.records.length ? '' : `<label>初回の予定日 <input type="date" name="firstDue" required min="${MIN_DATE}" max="${MAX_DATE}" value="${item?.firstDue ?? today}"></label>`}
      </div>
      <fieldset><legend>繰り返しの間隔</legend><div class="form-pair interval-input">
        <input type="number" inputmode="numeric" aria-label="間隔の数値" name="interval" required min="1" max="${unit === 'days' ? 730 : 24}" value="${item?.interval ?? 1}">
        <select aria-label="間隔の単位" name="unit"><option value="days" ${unit === 'days' ? 'selected' : ''}>日ごと</option><option value="months" ${unit === 'months' ? 'selected' : ''}>か月ごと</option></select>
      </div></fieldset>
      <label>メモ <span class="optional">任意</span><textarea name="note" maxlength="500" rows="3" placeholder="替えのフィルターの保管場所など">${escape(item?.note ?? '')}</textarea></label>
      ${error}<div class="dialog-actions">${cancel}<button class="button primary" type="submit">保存する</button></div>
    </form>`);
}

export function detailView(item) {
  return dialogShell(escape(item.name), `
    <div class="detail-meta"><span>${icon(PLACES[item.place].icon)}${PLACES[item.place].name}</span><span>${intervalLabel(item)}</span></div>
    <dl class="details"><div><dt>次の予定</dt><dd>${dateLabel(nextDue(item), 'full')}</dd></div>
      <div><dt>前回の手入れ</dt><dd>${item.records.length ? dateLabel(item.records.at(-1), 'full') : '記録なし'}</dd></div></dl>
    ${item.note ? '<p class="detail-note">' + escape(item.note) + '</p>' : ''}
    ${item.records.length ? '<details class="detail-history"><summary>完了履歴（' + item.records.length + '件）</summary><ul>' +
      [...item.records].reverse().map((day) => '<li>' + dateLabel(day, 'full') + '</li>').join('') + '</ul></details>' : ''}
    <div class="dialog-actions detail-actions">
      <button class="button ghost-danger" type="button" data-action="delete" data-id="${item.id}">削除</button>
      ${item.records.length ? `<button class="button secondary" type="button" data-action="undo" data-id="${item.id}">直近の完了を取消</button>` : ''}
      <button class="button secondary" type="button" data-action="edit" data-id="${item.id}">編集</button>
      <button class="button primary" type="button" data-action="complete" data-id="${item.id}">${icon('check')}完了を記録</button>
    </div>`);
}

export function completionView(item, today) {
  return dialogShell('完了を記録', `
    <form id="complete-form">
      <p class="dialog-intro">${escape(item.name)}</p>
      <label>手入れをした日 <input type="date" name="date" required min="${MIN_DATE}" max="${today}" value="${today}" autofocus></label>
      <p class="field-hint">いちばん新しい完了日をもとに次の予定を計算します。</p>
      ${error}<div class="dialog-actions">${cancel}<button class="button primary" type="submit">記録する</button></div>
    </form>`);
}

export function confirmView(title, message, label, destructive = false) {
  return dialogShell(title, `<form id="confirm-form"><p class="dialog-intro">${message}</p>${error}
    <div class="dialog-actions">${cancel}<button class="button ${destructive ? 'danger' : 'primary'}" type="submit">${label}</button></div></form>`);
}
