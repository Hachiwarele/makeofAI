import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chromium, devices, webkit } from 'playwright';
import axe from 'axe-core';

const root = process.env.TEST_URL || 'http://127.0.0.1:3000/';
const engine = process.env.BROWSER || 'chromium';
const output = process.env.SCREENSHOTS;
const when = new Date('2026-12-16T11:30:00+09:00');
const today = '2026-12-16';
const backupKey = 'teirecho.v1:' + new URL('./', root).pathname;
const name = '換気扇を掃除';
const engines = { chromium, webkit };

const browser = await engines[engine].launch({
  ...(engine === 'chromium' && process.env.CHROMIUM_EXECUTABLE ?
    { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}),
});
const errors = [];
const count = (page) => page.locator('.task').count();
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const nav = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const dialog = (page) => page.getByRole('dialog');
const visible = (locator) => locator.waitFor({ state: 'visible' });
const rows = (page) => page.locator('.task-detail');
const settle = (page) => page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

function watch(page) {
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
}
async function clearToast(page) {
  const close = button(page, '通知を閉じる');
  if (await close.isVisible()) await close.click();
}

async function audit(page, label) {
  await page.evaluate(axe.source);
  const result = await page.evaluate(() => window.axe.run(document, {
    runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
  }));
  assert.deepEqual(result.violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)]), [], label);
  console.log(label + ': axe 0 violations');
}

async function contextFor(profile) {
  return browser.newContext({
    ...(profile === 'mobile' ? devices['iPhone 13'] : { viewport: { width: 1440, height: 1050 } }),
    timezoneId: 'Asia/Tokyo',
    locale: 'ja-JP',
    acceptDownloads: true,
  });
}

async function writeFileInput(page, body) {
  await page.locator('#backup-input').setInputFiles({
    name: 'teirecho-test.json',
    mimeType: 'application/json',
    buffer: Buffer.isBuffer(body) ? body : Buffer.from(body),
  });
}

async function snapshot(page, name) {
  if (output) {
    await mkdir(output, { recursive: true });
    await page.screenshot({ path: output + '/' + name + '.png', fullPage: true, scale: 'css' });
  }
}

async function testLifecycle(profile) {
  const context = await contextFor(profile);
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  watch(page);
  await page.clock.setFixedTime(when);
  await page.goto(root);
  await visible(page.getByRole('heading', { name: '家の手入れ' }));
  await settle(page);
  assert.equal(await count(page), 6);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), page.viewportSize().width);
  await snapshot(page, engine + '-' + profile);
  await audit(page, profile + ' schedule');
  await button(page, '期限超過').click();
  assert.equal(await count(page), 1);
  await button(page, '今週の予定').click();
  assert.equal(await count(page), 2);
  await button(page, '今週より先').click();
  assert.equal(await count(page), 3);
  await button(page, 'すべて').click();
  await button(page, '予定を検索').click();
  await page.getByRole('searchbox').fill('ふぃるたー　シンク');
  assert.equal(await count(page), 1);
  await page.getByRole('searchbox').fill('見つからない');
  await visible(page.getByText('条件に合う予定はありません', { exact: true }));
  await button(page, '絞り込みを解除').click();
  assert.equal(await count(page), 6);

  await button(page, /期限を過ぎた手入れ/u).click();
  assert.equal(await count(page), 1);
  await page.getByRole('link', { name: '一覧' }).click();
  await visible(page.locator('.location-card').first());
  await button(page, /キッチン/u).click();
  await visible(button(page, 'キッチンの絞り込みを解除'));
  assert.equal(await count(page), 1);
  await button(page, 'キッチンの絞り込みを解除').click();
  assert.equal(await count(page), 6);

  await button(page, /自分の手入れ帖を始める/u).click();
  await button(page, '始める').click();
  await visible(page.getByText('手入れの予定はまだありません', { exact: true }));
  await clearToast(page);
  await button(page, '最初の手入れを追加').click();
  await visible(dialog(page));
  await audit(page, profile + ' editor');
  assert.equal(await page.evaluate(() => document.activeElement.name), 'name');
  await page.getByLabel('手入れの名前').fill('    ');
  await button(page, '保存する').click();
  await visible(dialog(page).getByText('手入れの名前を入力してください。'));
  await page.getByLabel('手入れの名前').fill(name);
  await page.getByLabel('場所', { exact: true }).selectOption('bath');
  await page.getByLabel('初回の予定日').fill(today);
  await page.getByLabel('間隔の単位').selectOption('days');
  await page.getByLabel('間隔の数値').fill('731');
  await button(page, '保存する').click();
  assert.equal(await page.getByLabel('間隔の数値').evaluate((input) => input.validity.rangeOverflow), true);
  await page.getByLabel('間隔の数値').fill('14');
  await dialog(page).getByRole('textbox', { name: 'メモ 任意' }).fill('取扱説明書は棚の上。');
  await button(page, '保存する').click();
  await visible(rows(page).getByText(name, { exact: true }));
  await page.reload();
  await visible(rows(page).getByText(name, { exact: true }));
  assert.equal(await count(page), 1);

  await rows(page).filter({ hasText: name }).click();
  await visible(dialog(page).getByText('取扱説明書は棚の上。', { exact: true }));
  await audit(page, profile + ' detail');
  await button(page, '編集').click();
  await page.getByLabel('手入れの名前').fill(name + '（浴室）');
  await button(page, '保存する').click();
  await visible(rows(page).getByText(name + '（浴室）', { exact: true }));
  await clearToast(page);
  await button(page, name + '（浴室）の完了を記録').click();
  await button(page, '記録する').click();
  await visible(rows(page).getByText('12月30日', { exact: true }));
  await nav(page, '履歴').click();
  await visible(page.locator('.history-row').getByText(name + '（浴室）', { exact: true }));
  await audit(page, profile + ' history');
  await page.getByLabel('場所', { exact: true }).selectOption('entry');
  await visible(page.getByText('この場所には完了の記録がありません', { exact: true }));
  await page.getByLabel('場所', { exact: true }).selectOption('bath');
  await page.locator('.history-row').click();
  await dialog(page).locator('summary').click();
  await visible(dialog(page).getByRole('listitem').getByText('2026年12月16日'));
  await button(page, '完了を記録').click();
  await button(page, '記録する').click();
  await visible(dialog(page).getByText('この日付はすでに記録されています。'));
  await button(page, 'キャンセル').click();
  await page.locator('.history-row').click();
  await button(page, '直近の完了を取消').click();
  await button(page, '完了を取り消す').click();
  await visible(page.getByText('完了の記録はまだありません', { exact: true }));

  await nav(page, 'データ管理').click();
  await visible(page.getByRole('heading', { name: 'バックアップ', exact: true }));
  await audit(page, profile + ' data');
  const [download] = await Promise.all([
    page.waitForEvent('download'), button(page, 'JSON を書き出す').click(),
  ]);
  assert.equal(download.suggestedFilename(), 'teirecho-' + today + '.json');
  const filename = await download.path();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'), button(page, 'ファイルを選ぶ').click(),
  ]);
  await chooser.setFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('INVALID') });
  await visible(page.getByText(/JSON を読み取れません/u));
  await writeFileInput(page, Buffer.alloc(1024 * 1024 + 1));
  await visible(page.getByText(/ファイルが大きすぎます/u));
  await writeFileInput(page, Buffer.from([0xFF]));
  await visible(page.getByText(/UTF-8 の JSON/u));
  await nav(page, '予定').click();
  await rows(page).filter({ hasText: name }).click();
  await button(page, '削除').click();
  await button(page, 'キャンセル').click();
  assert.equal(await count(page), 1);
  await rows(page).filter({ hasText: name }).click();
  await button(page, '削除').click();
  await button(page, '削除する').click();
  await visible(page.getByText('手入れの予定はまだありません', { exact: true }));
  await nav(page, 'データ管理').click();
  await page.locator('#backup-input').setInputFiles(filename);
  await button(page, '置き換えて復元').click();
  await visible(rows(page).getByText(name + '（浴室）', { exact: true }));
  await page.getByRole('link', { name: '保存とバックアップ' }).click();
  await button(page, '見本に切り替える').click();
  await dialog(page).getByRole('button', { name: '見本に切り替える' }).click();
  await visible(page.getByText('見本の手入れ帖を表示しています'));
  assert.equal(await count(page), 6);
  await context.close();
  console.log(profile + ': complete lifecycle and backup recovery');
}

async function testFaults() {
  const context = await contextFor('desktop');
  const page = await context.newPage();
  watch(page);
  const hostile = '<img src=missing onerror="document.body.dataset.unexpected=1">';
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
    key: backupKey,
    value: {
      version: 1, mode: 'personal',
      items: [{ id: 'provided', name: hostile, note: '<b>メモ</b>', place: 'other',
        interval: 1, unit: 'days', firstDue: today, records: [] }],
    },
  });
  await page.goto(root);
  await visible(rows(page).getByText(hostile, { exact: true }));
  assert.equal(await page.locator('.task-detail img').count(), 0);
  await rows(page).first().click();
  await visible(dialog(page).getByText('<b>メモ</b>', { exact: true }));
  assert.equal(await page.locator('#dialog-content b').count(), 0);
  await context.close();

  const recovered = await contextFor('desktop');
  const damaged = await recovered.newPage();
  watch(damaged);
  await damaged.addInitScript((key) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, '{damaged');
  }, backupKey);
  await damaged.goto(root);
  await visible(damaged.getByText(/保存データを読み取れません/u));
  await button(damaged, '手入れを追加').click();
  await damaged.getByLabel('手入れの名前').fill(name);
  await button(damaged, '保存する').click();
  await visible(dialog(damaged).getByText(/保存データを保護/u));
  await button(damaged, 'キャンセル').click();
  await nav(damaged, 'データ管理').click();
  const [rawDownload] = await Promise.all([
    damaged.waitForEvent('download'), button(damaged, '読み取れないデータを保存').click(),
  ]);
  assert.match(rawDownload.suggestedFilename(), /^teirecho-recovery-/);
  await writeFileInput(damaged, JSON.stringify({ version: 1, mode: 'personal', items: [] }));
  await button(damaged, '置き換えて復元').click();
  await visible(damaged.getByText('手入れの予定はまだありません', { exact: true }));
  assert.equal(await damaged.locator('#storage-error').isVisible(), false);
  await recovered.close();

  const denied = await contextFor('desktop');
  const blocked = await denied.newPage();
  watch(blocked);
  await blocked.addInitScript(() => {
    Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };
  });
  await blocked.goto(root);
  await button(blocked, '手入れを追加').click();
  await blocked.getByLabel('手入れの名前').fill(name);
  await button(blocked, '保存する').click();
  await visible(dialog(blocked).getByText(/端末に保存できませんでした/u));
  await button(blocked, 'キャンセル').click();
  assert.equal(await count(blocked), 6);
  await denied.close();

  const multi = await contextFor('desktop');
  const first = await multi.newPage();
  const second = await multi.newPage();
  watch(first);
  watch(second);
  await first.goto(root);
  await second.goto(root);
  await button(first, '手入れを追加').click();
  await first.getByLabel('手入れの名前').fill('別のタブで上書きしない');
  await button(second, '手入れを追加').click();
  await second.getByLabel('手入れの名前').fill(name);
  await button(second, '保存する').click();
  await visible(rows(second).getByText(name, { exact: true }));
  await button(first, '保存する').click();
  await visible(dialog(first).getByText(/別のタブで保存内容が変わりました/u));
  await button(first, '閉じる').click();
  await visible(rows(first).getByText(name, { exact: true }));
  await multi.close();
  console.log('fault injection: markup escaping, damaged data recovery, storage quota and concurrent-tab conflict');
}

async function testOffline() {
  const server = spawn(process.execPath, ['scripts/serve.mjs', '--port', '0'], {
    cwd: new URL('../', import.meta.url), stdio: ['ignore', 'pipe', 'inherit'],
  });
  const exited = once(server, 'exit');
  const context = await contextFor('mobile');
  try {
    const url = await Promise.race([
      once(server.stdout, 'data').then(([line]) => String(line).match(/http:\/\/[^\s]+/)[0]),
      exited.then(([code]) => { throw new Error('Offline test server exited with code ' + code); }),
    ]);
    const page = await context.newPage();
    const foreign = [];
    watch(page);
    page.on('request', (request) => {
      if (new URL(request.url()).origin !== new URL(url).origin) foreign.push(request.url());
    });
    await page.goto(url);
    await settle(page);
    await button(page, '手入れを追加').click();
    await page.getByLabel('手入れの名前').fill(name);
    await button(page, '保存する').click();
    await visible(rows(page).getByText(name, { exact: true }));
    server.kill();
    await exited;
    assert.equal((await page.reload()).status(), 200);
    await visible(rows(page).getByText(name, { exact: true }));
    await button(page, name + 'の完了を記録').click();
    await button(page, '記録する').click();
    await nav(page, '履歴').click();
    await visible(page.locator('.history-row').getByText(name, { exact: true }));
    assert.deepEqual(foreign, [], 'outbound requests');
  } finally {
    if (server.exitCode === null && server.signalCode === null) server.kill();
    await context.close();
  }
  console.log('offline: reload and update with the test server stopped; no third-party requests');
}

async function testLargeList() {
  const context = await contextFor('mobile');
  const page = await context.newPage();
  watch(page);
  const items = Array.from({ length: 500 }, (_, i) => ({
    id: 'load-' + i, name: '換気扇'.repeat(23) + String(i).padStart(3, '0'),
    place: 'other', interval: 1, unit: 'days', firstDue: today, records: [], note: '',
  }));
  await page.addInitScript(({ key, data }) => localStorage.setItem(key, data), {
    key: backupKey, data: JSON.stringify({ version: 1, mode: 'personal', items }),
  });
  await page.goto(root);
  await page.setViewportSize({ width: 320, height: 700 });
  assert.equal(await count(page), 50);
  await button(page, 'さらに表示').click();
  assert.equal(await count(page), 100);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await button(page, '予定を検索').click();
  await page.getByRole('searchbox').fill('499');
  assert.equal(await count(page), 1);
  await context.close();
  console.log('500-item schedule: batched rendering, long labels and search passed');
}

async function testViewports() {
  const context = await browser.newContext();
  const page = await context.newPage();
  watch(page);
  await page.goto(root);
  for (const width of [320, 360, 390, 600, 601, 768, 820, 821, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, 'schedule at ' + width);
  }
  await page.setViewportSize({ width: 320, height: 620 });
  await page.keyboard.press('Tab');
  await visible(page.getByRole('link', { name: '本文へ移動' }));
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
  await button(page, '手入れを追加').click();
  await visible(dialog(page));
  assert.ok(await dialog(page).evaluate((element) => element.clientWidth >= element.scrollWidth));
  await page.keyboard.press('Escape');
  await dialog(page).waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => document.activeElement.dataset.action), 'add');
  const timings = await page.evaluate(() => {
    const page = performance.getEntriesByType('navigation')[0];
    return { dcl: Math.round(page.domContentLoadedEventEnd), load: Math.round(page.loadEventEnd) };
  });
  console.log('320–1920px: no horizontal overflow, keyboard and dialog focus passed');
  console.log('local navigation timing (ms)', timings);
  await context.close();
}

try {
  const profiles = process.env.PROFILE ? [process.env.PROFILE] : ['desktop', 'mobile'];
  for (const profile of profiles) await testLifecycle(profile);
  await testFaults();
  await testOffline();
  await testLargeList();
  await testViewports();
  assert.deepEqual(errors, [], 'browser console and runtime errors');
  console.log(engine + ': all browser checks passed');
} finally {
  await browser.close();
}
