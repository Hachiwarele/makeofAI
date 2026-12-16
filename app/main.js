import {
  STORAGE_KEY, MAX_BACKUP, MAX_ITEMS, MAX_RECORDS, PLACES, DataError,
  todayAt, validDate, dateLabel, freshState, sampleState, parseBackup, scheduled, recordHistory, recordCount,
} from './model.js';
import {
  escape, scheduleView, scheduleRows, placesView, historyView, dataView,
  editorView, detailView, completionView, confirmView,
} from './views.js';

const $ = (selector) => document.querySelector(selector);
const view = $('#view');
const dialog = $('#dialog');
const dialogContent = $('#dialog-content');
const routes = ['schedule', 'places', 'history', 'data'];
const storageKey = STORAGE_KEY + ':' + new URL('./', import.meta.url).pathname;
const routeTitles = { schedule: '予定', places: '場所別', history: '履歴', data: 'データ管理' };

let today = todayAt();
let state;
let raw = null;
let storageIssue = '';
let badRaw = false;
let route = '';
let filters = { scope: 'all', place: 'all', query: '' };
let searching = false;
let scheduleLimit = 50;
let historyPlace = 'all';
let historyLimit = 40;
let modal = null;
let returnFocus = null;
let timer;
let fileRequest = 0;
let saving = false;

function readState() {
  badRaw = false;
  storageIssue = '';
  state = sampleState(today);
  try {
    raw = localStorage.getItem(storageKey);
    if (raw !== null) state = parseBackup(raw);
  } catch (error) {
    badRaw = error instanceof DataError;
    storageIssue = badRaw ?
      '保存データを読み取れません。データ管理から元のファイルを保存するか、バックアップで復元してください。' :
      'このブラウザでは端末への保存を利用できません。ブラウザの設定を確認してください。';
  }
}

function showStorageStatus() {
  const warning = $('#storage-error');
  warning.hidden = !storageIssue;
  warning.textContent = storageIssue;
  $('#save-label').textContent = storageIssue ? '保存状況を確認' : 'この端末に保存';
}

function render() {
  const time = $('#today-label');
  time.dateTime = today;
  time.textContent = dateLabel(today, 'weekday');
  showStorageStatus();
  document.querySelectorAll('[data-nav]').forEach((link) => {
    if (link.dataset.nav === route) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.title = routeTitles[route] + ' — 手入れ帖';
  if (route === 'schedule') {
    view.innerHTML = scheduleView(state, today);
    updateSchedule();
  } else if (route === 'places') {
    view.innerHTML = placesView(state.items, today);
  } else if (route === 'history') {
    view.innerHTML = historyView(recordHistory(state.items), historyLimit, historyPlace, today);
  } else {
    view.innerHTML = dataView(state, recordCount(state.items), badRaw);
  }
}

function updateSchedule() {
  const rows = scheduled(state.items, today, filters);
  const isFiltered = filters.scope !== 'all' || filters.place !== 'all' || Boolean(filters.query.trim());
  const placeFilter = $('[data-action="clear-place"]');
  placeFilter.hidden = filters.place === 'all';
  if (!placeFilter.hidden) {
    const name = PLACES[filters.place].name;
    $('#place-label').textContent = name;
    placeFilter.setAttribute('aria-label', name + 'の絞り込みを解除');
  }
  $('#schedule-rows').innerHTML = scheduleRows(rows, state, today, isFiltered, scheduleLimit);
  $('#result-count').textContent = rows.length + '件の予定';
  document.querySelectorAll('[data-action="filter"]').forEach((button) =>
    button.setAttribute('aria-pressed', String(button.dataset.filter === filters.scope)));
  const panel = $('#search-panel');
  panel.hidden = !searching;
  $('[data-action="search"]').setAttribute('aria-expanded', String(searching));
  const input = $('#search-query');
  if (input.value !== filters.query) input.value = filters.query;
}

function followHash(initial = false) {
  const value = location.hash.slice(1);
  if (value === 'main') return;
  route = routes.includes(value) ? value : 'schedule';
  if (dialog.open) closeDialog();
  render();
  if (!initial) {
    window.scrollTo(0, 0);
    $('#main').focus({ preventScroll: true });
  }
}

function navigate(next) {
  if (location.hash !== '#' + next) location.hash = next;
  else followHash();
}

function notify(message) {
  const toast = $('#toast');
  clearTimeout(timer);
  toast.hidden = false;
  $('#toast-message').textContent = message;
  $('#announcement').textContent = message;
  timer = setTimeout(() => { toast.hidden = true; }, 5200);
}

function showDialog(content, nextModal, opener) {
  modal = nextModal;
  dialogContent.innerHTML = content;
  if (!dialog.open) {
    returnFocus = opener;
    dialog.showModal();
  }
  const first = dialogContent.querySelector('[autofocus]') ?? dialogContent.querySelector('[data-action="close"]');
  first.focus({ preventScroll: true });
}

function closeDialog() {
  if (!dialog.open) return;
  dialog.close();
  modal = null;
}

dialog.addEventListener('close', () => {
  if (dialog.open) return;
  modal = null;
  let target = returnFocus;
  if (target && !target.isConnected) {
    const { action, id } = target.dataset;
    target = action && id ? $(`[data-action="${CSS.escape(action)}"][data-id="${CSS.escape(id)}"]`) :
      (action ? $(`[data-action="${CSS.escape(action)}"]`) : null);
  }
  (target && !target.hidden ? target : $('#main')).focus({ preventScroll: true });
  returnFocus = null;
});

function dialogError(message) {
  const error = $('#dialog-error');
  if (!error) return;
  error.hidden = false;
  error.textContent = message;
}

function failure(message) {
  throw new DataError(message);
}

async function save(next, allowRecovery) {
  const body = JSON.stringify(next);
  parseBackup(body);
  const expected = raw;
  function commit() {
    if (badRaw && !allowRecovery) failure('保存データを保護するため、データ管理から復元してください。');
    if (localStorage.getItem(storageKey) !== expected) {
      failure('別のタブで保存内容が変わりました。開き直してから再度お試しください。');
    }
    localStorage.setItem(storageKey, body);
  }
  try {
    if (navigator.locks) await navigator.locks.request(storageKey, commit);
    else commit();
  } catch (error) {
    if (error instanceof DataError) throw error;
    failure('端末に保存できませんでした。空き容量やブラウザの設定を確認してください。');
  }
  raw = body;
  state = next;
  badRaw = false;
  storageIssue = '';
}

const itemBy = (id) => state.items.find((item) => item.id === id);
const withItems = (items) => ({ ...state, items });
const replaceItem = (changed) => withItems(state.items.map((item) => item.id === changed.id ? changed : item));

function confirmAction(title, message, label, run, opener, destructive = false) {
  showDialog(confirmView(title, message, label, destructive), { kind: 'confirm', run }, opener);
}

function clearFilters() {
  filters = { scope: 'all', place: 'all', query: '' };
  scheduleLimit = 50;
  searching = false;
}

function selectPlace(place) {
  clearFilters();
  filters.place = place;
  if (route === 'schedule') {
    updateSchedule();
    $('#schedule-heading').scrollIntoView({ block: 'nearest' });
  } else navigate('schedule');
}

function download(rawText, name) {
  const url = URL.createObjectURL(new Blob([rawText], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function onAction(event) {
  const button = event.target.closest('[data-action]');
  if (!button || saving) return;
  const { action, id, filter, place } = button.dataset;
  const item = id ? itemBy(id) : null;
  if (id && !item) return;
  switch (action) {
    case 'add':
    case 'edit':
      showDialog(editorView(item, today, state.mode === 'sample'), { kind: 'edit', id }, button);
      break;
    case 'detail':
      showDialog(detailView(item), { kind: 'detail', id }, button);
      break;
    case 'complete':
      showDialog(completionView(item, today), { kind: 'complete', id }, button);
      break;
    case 'delete':
      confirmAction('手入れを削除', '「' + escape(item.name) + '」と、その完了履歴を削除します。',
        '削除する', () => [withItems(state.items.filter((entry) => entry.id !== id)), '手入れを削除しました。'], button, true);
      break;
    case 'undo':
      confirmAction('直近の完了を取り消す', dateLabel(item.records.at(-1), 'full') + 'の記録を取り消し、次の予定を計算し直します。',
        '完了を取り消す', () => [replaceItem({ ...item, records: item.records.slice(0, -1) }), '完了の記録を取り消しました。'], button);
      break;
    case 'start':
      confirmAction('自分の手入れ帖を始める', '見本の予定と履歴を片付けて、空の手入れ帖を開きます。',
        '始める', () => [freshState(), '最初の手入れを追加できます。', 'schedule'], button);
      break;
    case 'show-samples':
      confirmAction('見本に切り替える', '現在の予定と履歴を見本に置き換えます。残しておきたい記録は、先に書き出してください。',
        '見本に切り替える', () => [sampleState(today), '見本を表示しました。', 'schedule'], button, true);
      break;
    case 'close':
      closeDialog();
      break;
    case 'close-toast':
      $('#toast').hidden = true;
      break;
    case 'filter':
    case 'overview-filter':
      if (action === 'overview-filter') clearFilters();
      filters.scope = filter;
      scheduleLimit = 50;
      updateSchedule();
      if (action === 'overview-filter') {
        $('[data-action="filter"][data-filter="overdue"]').focus();
      }
      break;
    case 'search':
      searching = !searching;
      if (!searching) {
        filters.query = '';
        scheduleLimit = 50;
      }
      updateSchedule();
      if (searching) $('#search-query').focus();
      break;
    case 'place':
      selectPlace(place);
      break;
    case 'clear-place':
      filters.place = 'all';
      scheduleLimit = 50;
      updateSchedule();
      $('[data-action="filter"][aria-pressed="true"]').focus();
      break;
    case 'clear':
      clearFilters();
      updateSchedule();
      $('[data-action="filter"]').focus();
      break;
    case 'schedule':
      clearFilters();
      navigate('schedule');
      break;
    case 'more-schedule': {
      const nextIndex = scheduleLimit;
      scheduleLimit += 50;
      updateSchedule();
      document.querySelectorAll('.task-detail')[nextIndex]?.focus();
      break;
    }
    case 'more-history':
      historyLimit += 40;
      render();
      document.querySelectorAll('.history-row')[historyLimit - 40]?.focus();
      break;
    case 'export':
      download(JSON.stringify(state), 'teirecho-' + today + '.json');
      notify('バックアップを書き出しました。');
      break;
    case 'raw-export':
      if (badRaw && raw !== null) download(raw, 'teirecho-recovery-' + today + '.json');
      break;
    case 'choose-file':
      $('#backup-input').click();
      break;
  }
}

function editItem(form, id) {
  const fields = new FormData(form);
  const old = itemBy(id);
  const name = fields.get('name').trim();
  const place = fields.get('place');
  const unit = fields.get('unit');
  const interval = Number(fields.get('interval'));
  const firstDue = old?.records.length ? old.firstDue : fields.get('firstDue');
  const note = fields.get('note').trim();
  if (!name) failure('手入れの名前を入力してください。');
  if (!validDate(firstDue)) failure('有効な予定日を入力してください。');
  const base = !old && state.mode === 'sample' ? freshState() : state;
  if (!old && base.items.length >= MAX_ITEMS) failure('予定は500件まで登録できます。');

  const entry = {
    id: old?.id ?? randomId(), name, place, firstDue, unit, interval, note,
    records: old?.records ?? [],
  };
  const next = old ? replaceItem(entry) : { ...base, items: [...base.items, entry] };
  return [next, old ? '手入れの内容を更新しました。' : '手入れを追加しました。', old ? null : 'schedule'];
}

function randomId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function completeItem(form, id) {
  const item = itemBy(id);
  const completed = new FormData(form).get('date');
  if (!validDate(completed) || completed > todayAt()) failure('今日までの日付を入力してください。');
  if (item.records.includes(completed)) failure('この日付はすでに記録されています。');
  if (recordCount(state.items) >= MAX_RECORDS) failure('完了の記録は3,000件まで保存できます。');
  const records = [...item.records, completed].sort();
  return [replaceItem({ ...item, records }), '完了を記録しました。'];
}

async function submit(event) {
  event.preventDefault();
  const form = event.target;
  if (!modal || saving) return;
  const submitter = event.submitter;
  saving = true;
  if (submitter) submitter.disabled = true;
  try {
    let result;
    if (modal.kind === 'edit') result = editItem(form, modal.id);
    else if (modal.kind === 'complete') result = completeItem(form, modal.id);
    else if (modal.kind === 'confirm') result = modal.run();
    else return;
    const [next, message, routeAfter, allowRecovery] = result;
    await save(next, allowRecovery);
    closeDialog();
    if (routeAfter) {
      clearFilters();
      navigate(routeAfter);
    } else render();
    notify(message);
  } catch (error) {
    dialogError(error instanceof DataError ? error.message : '変更を保存できませんでした。入力内容を確認してください。');
  } finally {
    saving = false;
    if (submitter) submitter.disabled = false;
  }
}

async function readFile(input) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const request = ++fileRequest;
  const message = $('#import-error');
  message.hidden = true;
  try {
    if (file.size > MAX_BACKUP) failure('ファイルが大きすぎます。1 MB 以下のバックアップを選んでください。');
    const rawFile = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    const imported = parseBackup(rawFile);
    if (fileRequest !== request || !input.isConnected) return;
    confirmAction('バックアップを復元', '予定 ' + imported.items.length + '件、完了の記録 ' +
      recordCount(imported.items) + '件を復元し、このブラウザの手入れ帖を置き換えます。',
      '置き換えて復元', () => [imported, 'バックアップを復元しました。', 'schedule', true],
      $('[data-action="choose-file"]'), true);
  } catch (error) {
    if (fileRequest !== request || !message.isConnected) return;
    message.hidden = false;
    message.textContent = error instanceof DataError ? error.message : 'ファイルを読み込めませんでした。UTF-8 の JSON ファイルを選んでください。';
  }
}

$('.skip-link').addEventListener('click', (event) => {
  event.preventDefault();
  $('#main').focus();
  $('#main').scrollIntoView();
});
document.addEventListener('click', onAction);
dialog.addEventListener('submit', submit);
dialog.addEventListener('cancel', (event) => { if (saving) event.preventDefault(); });
document.addEventListener('input', (event) => {
  if (event.target.id === 'search-query') {
    filters.query = event.target.value;
    scheduleLimit = 50;
    updateSchedule();
  }
});
document.addEventListener('change', (event) => {
  const input = event.target;
  if (input.id === 'history-place') {
    historyPlace = input.value;
    historyLimit = 40;
    render();
    $('#history-place').focus({ preventScroll: true });
  }
  if (input.id === 'backup-input') void readFile(input);
  if (input.name === 'unit' && input.form?.id === 'edit-form') {
    input.form.elements.interval.max = input.value === 'days' ? '730' : '24';
  }
});
window.addEventListener('hashchange', () => followHash());
window.addEventListener('storage', (event) => {
  if (event.key !== storageKey && event.key !== null) return;
  if (dialog.open) {
    notify('別のタブで手入れ帖が更新されました。');
    return;
  }
  readState();
  render();
});
dialog.addEventListener('close', () => {
  try {
    if (localStorage.getItem(storageKey) !== raw) {
      readState();
      render();
    }
  } catch {
    // Loading and writing already report storage permission failures.
  }
});

function refreshDay() {
  const current = todayAt();
  if (current !== today && !dialog.open) {
    today = current;
    if (raw === null && !storageIssue) state = sampleState(today);
    render();
  }
}

document.addEventListener('visibilitychange', refreshDay);
setInterval(refreshDay, 60000);

readState();
followHash(true);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // The notebook also works as an ordinary online site.
  });
}
