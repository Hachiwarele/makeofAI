import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, devices } from 'playwright';

const base = new URL(process.env.TEST_URL || 'http://127.0.0.1:3000/');
const target = process.env.SCREENSHOTS || 'artifacts/mono';
const operation = process.env.MEDIA || 'all';
await mkdir(target, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ['--enable-unsafe-swiftshader'],
});

function route(id = '') {
  const url = new URL(base);
  url.hash = '#/' + id;
  return url.href;
}
const heading = (page, name) => page.locator('main').getByRole('heading', { name, level: 1, exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const rest = (page, duration = 450) => page.waitForTimeout(duration);
const instrumentOptions = { locale: 'ja-JP', timezoneId: 'Asia/Tokyo' };

async function capture() {
  const context = await browser.newContext({
    ...instrumentOptions, viewport: { width: 1280, height: 820 },
    recordVideo: { dir: 'artifacts/mono-video', size: { width: 1280, height: 820 } },
  });
  const page = await context.newPage();
  const video = page.video();
  try {
    await page.goto(route());
    await heading(page, 'ワークスペース').waitFor();
    await rest(page, 900);
    await page.locator('.launcher-tile[href="#/timer"]').click();
    await heading(page, 'タイマー').waitFor();
    await rest(page);
    const dial = page.getByRole('slider', { name: '時間設定ダイヤル' });
    if (await dial.count()) {
      await dial.focus();
      for (const _step of [1, 2, 3]) {
        await dial.press('ArrowRight');
        await rest(page, 125);
      }
    }
    await button(page, '開始').click();
    await rest(page, 660);
    await page.goBack();
    await heading(page, 'ワークスペース').waitFor();
    await rest(page, 500);
    await page.locator('.launcher-tile[href="#/world"]').click();
    await heading(page, '世界時計').waitFor();
    const canvas = page.locator('.mono-world-surface');
    await canvas.locator('canvas').waitFor();
    await rest(page, 650);
    const globe = await canvas.boundingBox();
    if (!globe) throw new Error('The interactive globe must be visible');
    const startX = globe.x + globe.width * .45;
    const startY = globe.y + globe.height * .47;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + globe.width * .31, startY - globe.height * .12, { steps: 22 });
    await page.mouse.up();
    await rest(page, 890);
    await page.goBack();
    await heading(page, 'ワークスペース').waitFor();
    await page.locator('.launcher-tile[href="#/random"]').click();
    await heading(page, 'ランダム').waitFor();
    await rest(page);
    await button(page.locator('.chance-draw-form'), '転がす').click();
    await page.locator('.chance-result-readout').filter({ hasText: /^[1-6]$/u }).waitFor();
    await rest(page, 1000);
  } finally {
    await context.close();
  }
  if (!video) throw new Error('Video capture did not start');
  const path = join(target, 'mono-motion.webm');
  await video.saveAs(path);
  console.log('Recorded ' + path);
}

async function measure() {
  const context = await browser.newContext({ ...devices['iPhone 13'], ...instrumentOptions, serviceWorkers: 'block' });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  try {
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 94000,
      connectionType: 'cellular4g',
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.addInitScript(() => {
      window.monoLcp = 0;
      window.monoLongTasks = 0;
      new PerformanceObserver((list) => {
        window.monoLcp = list.getEntries().at(-1)?.startTime || 0;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((list) => {
        window.monoLongTasks += list.getEntries().length;
      }).observe({ type: 'longtask', buffered: true });
    });
    await page.goto(route());
    await heading(page, 'ワークスペース').waitFor();
    await rest(page, 1050);
    const network = await page.evaluate(() => {
      const resources = performance.getEntriesByType('resource');
      const navigation = performance.getEntriesByType('navigation')[0];
      return {
        loadMs: Math.round(navigation.loadEventEnd), lcpMs: Math.round(window.monoLcp), longTasks: window.monoLongTasks,
        requestCount: resources.length + 1,
        transferBytes: resources.reduce((sum, item) => sum + item.transferSize, navigation.transferSize),
      };
    });
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.goto(route('world'));
    await heading(page, '世界時計').waitFor();
    await page.locator('canvas').first().waitFor();
    await rest(page, 350);
    const surface = page.locator('.mono-world-surface');
    const globe = await surface.boundingBox();
    if (!globe) throw new Error('Missing globe interaction area');
    const renderer = await surface.getAttribute('data-renderer');
    const framesPending = page.evaluate(() => new Promise((resolve) => {
      const deltas = [];
      let previous;
      function step(now) {
        if (typeof previous === 'number') deltas.push(now - previous);
        previous = now;
        if (deltas.length < 100) requestAnimationFrame(step);
        else {
          deltas.sort((a, b) => a - b);
          resolve({
            sampledFrames: deltas.length, medianMs: deltas[50], p95Ms: deltas[94],
            maxMs: deltas.at(-1),
          });
        }
      }
      requestAnimationFrame(step);
    }));
    const initialX = globe.x + globe.width * .31;
    const initialY = globe.y + globe.height * .42;
    await page.mouse.move(initialX, initialY);
    await page.mouse.down();
    for (let index = 1; index <= 35; index++) {
      await page.mouse.move(initialX + index * globe.width / 115, initialY + Math.sin(index * .11) * 17);
      await rest(page, 14);
    }
    await page.mouse.up();
    const frames = await framesPending;
    const report = { source: base.href, profile: 'iPhone 13 emulation', renderer, network, frames };
    await writeFile(join(target, 'mono-performance.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report));
  } finally {
    await context.close();
  }
}

try {
  if (operation !== 'perf') await capture();
  if (operation !== 'video') await measure();
} finally {
  await browser.close();
}
