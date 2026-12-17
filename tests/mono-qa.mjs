import assert from 'node:assert/strict';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { join } from 'node:path';
import { chromium, firefox, webkit, devices } from 'playwright';
import axe from 'axe-core';

const engine = process.env.BROWSER || 'chromium';
const profiles = {
  desktop: { viewport: { width: 1440, height: 900 } },
  iphone: devices['iPhone 13'],
  android: devices['Pixel 7'],
  tablet: devices['iPad Mini'],
  compact: { viewport: { width: 320, height: 740 }, hasTouch: true },
};
const profile = process.env.PROFILE || (engine === 'webkit' ? 'iphone' : 'desktop');
const base = new URL(process.env.TEST_URL || 'http://127.0.0.1:3000/');
const localOrigin = base.origin;
const today = new Date('2026-07-28T10:09:00+09:00');
const shots = process.env.SCREENSHOTS;
const categories = (process.env.QA_CASES || 'layout,workflows,offline').split(',');
const routeNames = {
  home: 'ワークスペース', timer: 'タイマー', calculator: '電卓', notes: 'メモ帳', world: '世界時計',
  calendar: 'カレンダー', stopwatch: 'ストップウォッチ', convert: '単位変換', random: 'ランダム', settings: '設定',
};
const engineSet = { chromium, firefox, webkit };
const failures = [];
const consoleErrors = [];
const requests = new Set();
const launch = engine === 'chromium' && process.env.CHROMIUM_EXECUTABLE
  ? { executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--enable-unsafe-swiftshader'] } : {};
const browser = await engineSet[engine].launch(launch);

function settings(extra = {}) {
  const viewport = { ...profiles[profile] };
  if (engine === 'firefox') delete viewport.isMobile;
  return {
    ...viewport, locale: 'ja-JP', timezoneId: 'Asia/Tokyo',
    acceptDownloads: true, ...extra,
  };
}

async function makeContext(extra = {}) {
  const context = await browser.newContext(settings(extra));
  context.setDefaultTimeout(6800);
  context.on('page', (page) => {
    page.on('pageerror', (error) => consoleErrors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    page.on('request', (request) => { requests.add(request.url()); });
  });
  return context;
}
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const field = (page, name) => page.getByLabel(name, { exact: true });
const main = (page) => page.locator('main');
const timeout = (page, wait) => page.waitForTimeout(wait);

async function check(name, test) {
  try {
    await test();
    console.log('PASS ' + name);
  } catch (error) {
    failures.push(name + ': ' + error.message);
    console.error('FAIL ' + name + ': ' + error.message);
  }
}

async function route(page, entry, url = base) {
  const next = new URL(url);
  next.hash = entry === 'home' ? '#/' : '#/' + entry;
  await page.goto(next.href, { waitUntil: 'domcontentloaded' });
  await main(page).getByRole('heading', { name: routeNames[entry], exact: true, level: 1 }).waitFor();
}

async function hasText(locator, text) {
  await locator.filter({ hasText: text }).first().waitFor();
}

async function snapshot(page, mark) {
  if (!shots) return;
  await mkdir(shots, { recursive: true });
  await page.screenshot({
    path: join(shots, 'mono-' + profile + '-' + mark + '.png'),
    fullPage: true, scale: 'css', animations: 'disabled',
  });
}

async function layout() {
  const context = await makeContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  try {
    await page.clock.setFixedTime(today);
    for (const [entry, heading] of Object.entries(routeNames)) {
      await check('route ' + entry + ' · ' + profile, async () => {
        await route(page, entry);
        assert.equal(await page.locator('html').getAttribute('lang'), 'ja');
        assert.equal(await main(page).getByRole('heading', { name: heading, exact: true, level: 1 }).count(), 1);
        const dimensions = await page.evaluate(() => ({
          scroll: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), width: innerWidth,
        }));
        assert.ok(dimensions.scroll <= dimensions.width + 1, 'horizontal overflow ' + JSON.stringify(dimensions));
        if (entry === 'home' || entry === 'world' || entry === 'timer' || entry === 'random') {
          if (entry === 'world') await page.locator('canvas').first().waitFor();
          await snapshot(page, entry);
        }
        if (categories.includes('axe')) {
          await page.evaluate(axe.source);
          const result = await page.evaluate(() => window.axe.run(document, {
            runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
          }));
          assert.deepEqual(result.violations.map((item) => ({
            rule: item.id, targets: item.nodes.map((node) => node.target.join(' ')),
          })), []);
        }
      });
    }

  } finally {
    await context.close();
  }
}

async function calculator(page) {
  await route(page, 'calculator');
  const expression = field(page, '計算式');
  await expression.fill('0.1+0.2*(4+1)');
  await expression.press('Enter');
  await hasText(page.locator('.math-result'), /^1\.1$/u);
  await btn(page, 'メモに保存').click();
  await expression.fill('1/0');
  await expression.press('Enter');
  await page.getByRole('alert').filter({ hasText: /0/u }).waitFor();
  const history = page.locator('.math-history-list');
  await hasText(history, '0.1+0.2*(4+1)');
  await route(page, 'notes');
  await page.locator('.notes-items').getByText(/電卓|計算/u).first().waitFor();
}

async function notes(page) {
  await route(page, 'notes');
  await btn(page, '新規メモ').click();
  const title = field(page, 'メモのタイトル');
  const body = field(page, 'メモの本文');
  await title.fill('QAメモの保存');
  await body.fill('改行とチェック欄\n- [ ] 片付け');
  await btn(page, 'メモのピン留め').click();
  await page.reload();
  const listing = page.locator('.notes-items').getByText('QAメモの保存');
  await listing.click();
  assert.equal(await title.inputValue(), 'QAメモの保存');
  assert.equal(await body.inputValue(), '改行とチェック欄\n- [ ] 片付け');
  await btn(page, 'ゴミ箱に移動').click();
  const confirm = page.getByRole('dialog').getByRole('button', { name: /ゴミ箱|移動/u });
  if (await confirm.count()) await confirm.last().click();
  await btn(page, 'ゴミ箱').click();
  await listing.click();
  await btn(page, 'メモを復元').click();
  const scopes = page.locator('.notes-scopes');
  if (!(await scopes.isVisible())) await btn(page, 'メモ一覧に戻る').click();
  await scopes.getByRole('button', { name: /すべて/u }).click();
  await listing.waitFor();
  const file = page.waitForEvent('download');
  await btn(page, 'すべてのメモを書き出す').click();
  assert.match((await file).suggestedFilename(), /mono-notebook\.json$/u);
}

async function timer(page) {
  await route(page, 'timer');
  const queue = page.locator('.time-queue-row');
  const slots = page.getByRole('group', { name: '時間を数値で設定' }).getByRole('spinbutton');
  for (const name of ['QAタイマー①', 'QAタイマー②']) {
    if ((await queue.count()) === 0 || name.endsWith('②')) await btn(page, 'タイマーを追加').click();
    await field(page, '名前').fill(name);
    await slots.nth(1).fill('15');
    await btn(page, '開始').click();
  }
  await hasText(page.locator('.time-section-count'), /^2件 稼働中$/u);
  await route(page, 'calculator');
  await btn(page, '実行中のタイマー').first().waitFor();
  await route(page, 'timer');
  await hasText(page.locator('.time-section-count'), /^2件 稼働中$/u);
  await btn(page, '一時停止').click();
  await btn(page, '再開').click();
  await btn(page, 'リセット').click();
  await btn(page, 'プリセットを登録').click();
  await field(page, 'プリセット名').fill('QA 15分');
  await btn(page, 'プリセットを保存').click();
  await btn(page, 'QA 15分').waitFor();
  await page.clock.setFixedTime(new Date(today.getTime() + 16 * 60_000));
  await page.reload();
  await hasText(queue.filter({ hasText: 'QAタイマー①' }), '完了');
  await page.clock.setFixedTime(today);
}

async function stopwatch(page) {
  await route(page, 'stopwatch');
  await btn(page, '開始').click();
  await timeout(page, 160);
  await btn(page, 'ラップ').click();
  await timeout(page, 240);
  await btn(page, 'ラップ').click();
  assert.equal(await page.locator('.time-lap-table tbody tr').count(), 2);
  await route(page, 'calculator');
  await btn(page, '実行中のストップウォッチ').first().waitFor();
  await route(page, 'stopwatch');
  await btn(page, '停止').click();
  await btn(page, '再開').click();
  await btn(page, 'リセット').click();
  await page.getByText('ラップの記録はありません', { exact: true }).waitFor();
}

async function converter(page) {
  await route(page, 'convert');
  await btn(page, '温度').click();
  await field(page, '変換元').selectOption('c');
  await field(page, '変換先').selectOption('f');
  await field(page, '変換する数値').fill('100');
  await hasText(page.locator('output[aria-label="換算結果"]'), /^212$/u);
  await btn(page, '変換元と変換先を入れ替える').click();
  await hasText(page.locator('output[aria-label="換算結果"]'), /^100$/u);
  await field(page, '変換する数値').fill('不正');
  await page.getByRole('alert').waitFor();
}

async function world(page) {
  await route(page, 'world');
  const surface = page.locator('.mono-world-surface');
  await surface.locator('canvas').waitFor();
  const rect = await surface.boundingBox();
  assert.ok(rect && rect.width > 100 && rect.height > 100, 'globe interaction area size');
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width / 2 + 42, rect.y + rect.height / 2 - 15, { steps: 8 });
  await page.mouse.up();
  await btn(page, '都市を追加').click();
  await field(page, '都市名・国名を検索').fill('パリ');
  await page.getByRole('dialog').getByRole('button', { name: /パリ/u }).click();
  await hasText(page.locator('.mono-world-readout h2'), 'パリ');
  await page.getByRole('button', { name: /パリ.*削除/u }).click();
  assert.equal(await page.locator('.mono-world-city-name').getByText('パリ', { exact: true }).count(), 0);
}

async function calendar(page) {
  await route(page, 'calendar');
  const viewButtons = page.getByRole('group', { name: 'カレンダーの表示' });
  for (const label of ['週', '日', '月']) {
    const button = btn(viewButtons, label);
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
  }
  await btn(page, '予定を追加').click();
  const editor = page.getByRole('dialog');
  await field(editor, '予定の名前').fill('QA予定の繰り返し');
  await field(editor, '終日').uncheck();
  await field(editor, '開始時刻').fill('12:30');
  await field(editor, '終了時刻').fill('13:00');
  await field(editor, '繰り返し').selectOption('daily');
  await btn(editor, '保存').click();
  await btn(viewButtons, '日').click();
  await btn(page, '次へ').click();
  await page.locator('.mono-cal-agenda').getByRole('button', { name: /QA予定の繰り返し/u }).waitFor();
  await btn(page, '前へ').click();
  const event = page.locator('.mono-cal-agenda').getByRole('button', { name: /QA予定の繰り返し/u });
  await event.click();
  await btn(editor, 'タイマー').click();
  await btn(editor, 'タイマーを追加').click();
  await route(page, 'timer');
  await hasText(page.locator('.time-queue-row'), 'QA予定の繰り返し');
  await route(page, 'home');
  await page.getByText('QA予定の繰り返し', { exact: true }).first().waitFor();
}

async function random(page) {
  await route(page, 'random');
  const output = page.locator('.chance-result-readout');
  await btn(page.locator('.chance-draw-form'), '転がす').click();
  await hasText(output, /^[1-6]$/u);
  await btn(page, 'コイン').click();
  await btn(page.locator('.chance-draw-form'), 'コインを投げる').click();
  await hasText(output, /^(表|裏)$/u);
  await btn(page, 'ルーレット').click();
  await field(page, '選択肢 1').fill('朝読書');
  await field(page, '選択肢 2').fill('午後読書');
  await btn(page.locator('.chance-draw-form'), 'ルーレットを回す').click();
  await hasText(output, /^(朝読書|午後読書|コーヒーを淹れる|机を片付ける)$/u);
  await btn(page, '乱数').click();
  await field(page, '下限').fill('42');
  await field(page, '上限').fill('42');
  await btn(page, '乱数を生成').click();
  await hasText(output, /^42$/u);
  await btn(page, 'メモに保存').click();
  await route(page, 'notes');
  await page.locator('.notes-items').getByText(/乱数の結果/u).waitFor();
}

async function shell(page) {
  await route(page, 'home');
  await btn(page, '並べ替え').click();
  await btn(page, 'タイマーを後ろへ').click();
  const order = page.locator('[data-launcher-id]');
  assert.equal(await order.first().getAttribute('data-launcher-id'), 'calculator');
  await btn(main(page), '完了').first().click();
  await page.reload();
  assert.equal(await order.first().getAttribute('data-launcher-id'), 'calculator');

  await page.keyboard.press('Control+k');
  const command = page.getByRole('combobox', { name: 'アプリを検索' });
  await command.fill('温度');
  await command.press('Enter');
  await main(page).getByRole('heading', { name: '単位変換', level: 1 }).waitFor();
  await page.goBack();
  await main(page).getByRole('heading', { name: 'ワークスペース', level: 1 }).waitFor();

  await route(page, 'settings');
  for (const [name, id] of [['ライト', 'light'], ['ガラス', 'glass'], ['モノクロ', 'mono'], ['ダーク', 'dark']]) {
    await btn(page, name).click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), id);
  }
  await page.emulateMedia({ colorScheme: 'dark' });
  await btn(page, 'システム').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');

  const widget = page.getByRole('switch', { name: '今日の予定', exact: true });
  await widget.uncheck();
  await route(page, 'home');
  assert.equal(await page.getByRole('heading', { name: '今日の予定', exact: true }).count(), 0);
  await route(page, 'settings');
  await widget.check();
  await btn(page, 'ダーク').click();
  const exported = page.waitForEvent('download');
  await btn(page, '書き出す').click();
  const backup = await exported;
  assert.match(backup.suggestedFilename(), /mono.*\.json$/u);
  const choose = page.locator('input[type="file"]');
  await choose.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{invalid') });
  await page.getByRole('alert').waitFor();
  await btn(page, 'ライト').click();
  await choose.setInputFiles(await backup.path());
  await btn(page, '置き換えて復元').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
}

async function fullBackup(page) {
  await route(page, 'settings');
  const exportEvent = page.waitForEvent('download');
  await btn(page, '書き出す').click();
  const download = await exportEvent;
  const saved = await download.path();
  const data = JSON.parse(await readFile(saved, 'utf8'));
  for (const key of ['calculator', 'notebook', 'timers', 'stopwatch', 'calendar.events', 'world.cities']) {
    assert.ok(Object.hasOwn(data.data, key), 'full backup contains ' + key);
  }
  await page.locator('input[type="file"]').setInputFiles(saved);
  await btn(page, '置き換えて復元').click();
  await route(page, 'notes');
  await page.locator('.notes-items').getByText('QAメモの保存', { exact: true }).waitFor();
  await route(page, 'calculator');
  await hasText(page.locator('.math-history-list'), '0.1+0.2*(4+1)');
}

async function storage() {
  const context = await makeContext();
  try {
    const first = await context.newPage();
    const other = await context.newPage();
    await route(other, 'notes');
    await route(first, 'notes');
    await btn(first, '新規メモ').click();
    await field(first, 'メモのタイトル').fill('別タブ同期');
    await other.locator('.notes-items').getByText('別タブ同期', { exact: true }).waitFor();
  } finally {
    await context.close();
  }
  const quota = await makeContext();
  try {
    await quota.addInitScript(() => {
      const persist = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith('mono-workspace:')) throw new DOMException('Quota is full', 'QuotaExceededError');
        persist.call(this, key, value);
      };
    });
    const page = await quota.newPage();
    await route(page, 'notes');
    await btn(page, '新規メモ').click();
    await field(page, 'メモのタイトル').fill('IndexedDBに保存');
    await route(page, 'settings');
    await page.getByText(/IndexedDB|ブラウザ内の予備領域/u).waitFor();
    await page.reload();
    await route(page, 'notes');
    await page.locator('.notes-items').getByText('IndexedDBに保存', { exact: true }).waitFor();
  } finally {
    await quota.close();
  }
}

async function workflows() {
  const context = await makeContext();
  const page = await context.newPage();
  try {
    await page.clock.setFixedTime(today);
    for (const [name, flow] of Object.entries({
      shell, calculator, notes, timer, stopwatch, converter, world, calendar, random, fullBackup,
    })) {
      await check('workflow ' + name, () => flow(page));
    }
  } finally {
    await context.close();
  }
}

async function quality() {
  const fallback = await makeContext({ reducedMotion: 'reduce' });
  try {
    await fallback.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type.startsWith('webgl') ? null : getContext.call(this, type, ...args);
      };
    });
    const page = await fallback.newPage();
    const gpuRequests = [];
    page.on('request', (request) => { if (request.url().includes('globe-webgl-')) gpuRequests.push(request.url()); });
    await route(page, 'world');
    const surface = page.locator('.mono-world-surface[data-renderer="canvas"]');
    const canvas = surface.locator('canvas');
    await canvas.waitFor();
    await page.waitForFunction(() => {
      const stage = document.querySelector('.mono-world-surface canvas');
      if (!(stage instanceof HTMLCanvasElement)) return false;
      return Boolean(stage.getContext('2d')?.getImageData(stage.width / 2, stage.height / 2, 1, 1).data[3]);
    });
    const before = await canvas.evaluate((element) => element.toDataURL());
    await surface.press('ArrowRight');
    await page.waitForFunction((value) => document.querySelector('.mono-world-surface canvas')?.toDataURL() !== value, before);
    assert.deepEqual(gpuRequests, [], 'Canvas does not download the GPU renderer');

    await route(page, 'home');
    const stage = page.locator('.stage-content');
    const animation = await stage.evaluate((element) => parseFloat(getComputedStyle(element).animationDuration));
    assert.ok(animation <= .001, 'reduced motion applies to the route transition');
    await page.setViewportSize({ width: 740, height: 390 });
    const size = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(size[0] <= size[1], 'no landscape overflow');
    await btn(page, 'カスタマイズ').click();
    await main(page).getByRole('heading', { name: '設定', level: 1 }).waitFor();
    for (const [theme, id] of [['ライト', 'light'], ['ガラス', 'glass'], ['モノクロ', 'mono']]) {
      await btn(page, theme).click();
      await page.waitForFunction((value) => document.documentElement.dataset.theme === value, id);
      await route(page, 'home');
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      await page.evaluate(axe.source);
      const violations = await page.evaluate(() => window.axe.run(document, {
        runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
      }).then((result) => result.violations.map((item) => [item.id, item.nodes.map((node) => node.target)])));
      assert.deepEqual(violations, [], theme + ' home accessibility');
      await route(page, 'settings');
    }
  } finally {
    await fallback.close();
  }

  const recovery = await makeContext();
  try {
    const broken = { format: 'mono-workspace', version: 1, revision: 1, data: { timers: { timers: 123 } } };
    await recovery.addInitScript((input) => {
      if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
      const key = 'mono-workspace:v1:' + new URL('./', location.href).pathname;
      if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(input));
    }, broken);
    const page = await recovery.newPage();
    await route(page, 'home');
    await route(page, 'settings');
    await page.getByText('保存データの確認が必要です').waitFor();
    const raw = page.waitForEvent('download');
    await btn(page, '読み込めなかったデータを保存').click();
    const rawDownload = await raw;
    assert.deepEqual(JSON.parse(await readFile(await rawDownload.path(), 'utf8')), broken);
    await page.locator('input[type="file"]').setInputFiles({
      name: 'empty.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ ...broken, data: {} })),
    });
    await btn(page, '置き換えて復元').click();
    await route(page, 'timer');
    await btn(page, 'タイマーを追加').click();
    assert.ok(await page.locator('.time-queue-row').count());
  } finally {
    await recovery.close();
  }
}

function contentType(name) {
  const extension = name.split('.').at(-1);
  const names = {
    html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8',
    css: 'text/css; charset=utf-8', png: 'image/png', svg: 'image/svg+xml',
    webmanifest: 'application/manifest+json', json: 'application/json',
    woff2: 'font/woff2', woff: 'font/woff', webp: 'image/webp',
  };
  return names[extension] || 'application/octet-stream';
}

async function offline() {
  const dist = new URL('../dist/', import.meta.url);
  const files = new Set(await readdir(dist, { recursive: true }));
  assert.ok(files.has('index.html'), 'build static files before offline testing');
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname).replace(/^\/makeofAI\//u, '') || 'index.html';
    if (!files.has(path)) return response.writeHead(404).end();
    try {
      const bytes = await readFile(new URL(path, dist));
      return response.writeHead(200, { 'Content-Type': contentType(path) }).end(bytes);
    } catch {
      return response.writeHead(404).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = new URL('http://127.0.0.1:' + server.address().port + '/makeofAI/');
  const context = await makeContext();
  const page = await context.newPage();
  try {
    await route(page, 'home', url);
    const manifestLink = await page.locator('link[rel="manifest"]').getAttribute('href');
    const manifestUrl = new URL(manifestLink, url);
    assert.equal(manifestUrl.pathname, '/makeofAI/mono.webmanifest');
    const metadata = await (await page.request.get(manifestUrl.href)).json();
    assert.equal(new URL(metadata.start_url, manifestUrl).pathname, '/makeofAI/');
    assert.equal(new URL(metadata.scope, manifestUrl).pathname, '/makeofAI/');

    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 15000 });
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    assert.equal(scope, url.href);
    const gone = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await gone;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await main(page).getByRole('heading', { name: 'ワークスペース', level: 1 }).waitFor();
    await route(page, 'calculator', url);
    await field(page, '計算式').fill('6*7');
    await field(page, '計算式').press('Enter');
    await hasText(page.locator('.math-result'), /^42$/u);
    console.log('Offline scope: ' + url.pathname);
  } finally {
    if (server.listening) {
      server.close();
      server.closeAllConnections();
    }
    await context.close();
  }
}

try {
  if (categories.includes('layout')) await layout();
  if (categories.includes('workflows')) await workflows();
  if (categories.includes('quality')) await check('Canvas fallback, themes, orientation, and damaged data recovery', quality);
  if (categories.includes('storage')) await check('two-tab synchronization and IndexedDB quota fallback', storage);
  if (categories.includes('offline')) await check('PWA subpath and offline reload', offline);
  await check('browser errors', async () => assert.deepEqual([...new Set(consoleErrors)], []));
  await check('no external requests', async () => {
    const foreign = [...requests].filter((value) => {
      const url = new URL(value);
      return url.protocol.startsWith('http') && url.origin !== localOrigin && url.hostname !== '127.0.0.1';
    });
    assert.deepEqual(foreign, []);
  });
} finally {
  await browser.close();
}

console.log(JSON.stringify({ engine, profile, categories, failures: failures.length }));
if (failures.length) process.exitCode = 1;
