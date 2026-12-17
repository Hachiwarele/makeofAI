import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { chromium, devices } from 'playwright';

const files = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/concepts.css': ['concepts.css', 'text/css; charset=utf-8'],
  '/concepts.mjs': ['concepts.mjs', 'application/javascript; charset=utf-8'],
};
const server = createServer(async (request, response) => {
  const [file, mime] = files[new URL(request.url, 'http://localhost').pathname] || [];
  if (!file) return response.writeHead(404).end();
  return response.writeHead(200, { 'Content-Type': mime }).end(await readFile(new URL(file, import.meta.url)));
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const root = 'http://127.0.0.1:' + server.address().port;
const directory = process.env.SCREENSHOTS || 'artifacts/prototypes';
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });

try {
  const fixtures = [
    ['instrument', '計器卓'],
    ['optical', '光学スタック'],
    ['orbit', '工具の軌道'],
  ];
  for (const [profile, options] of [
    ['desktop', { viewport: { width: 1440, height: 900 } }],
    ['mobile', devices['iPhone 13']],
  ]) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    for (const [id, label] of fixtures) {
      await page.goto(root + '/?capture&concept=' + id);
      await page.getByRole('heading', { name: label, exact: true }).waitFor();
      assert.equal(await page.locator('html').evaluate((element) => element.scrollWidth), options.viewport.width);
      await page.screenshot({ path: join(directory, label + '-' + profile + '.png'), fullPage: true, scale: 'css' });

      await page.getByRole('button', { name: '1分足す' }).click();
      assert.equal(await page.locator('#timer-value').textContent(), '06:00');
      await page.getByRole('button', { name: '開始', exact: true }).click();
      await page.getByRole('button', { name: 'リセット', exact: true }).waitFor();

      if (id === 'optical') {
        const open = page.getByRole('button', { name: 'アプリを開く' });
        assert.equal(await open.getAttribute('aria-expanded'), 'false');
        await open.click();
        assert.equal(await page.getByRole('button', { name: 'アプリを閉じる' }).getAttribute('aria-expanded'), 'true');
      }
      if (id === 'orbit') {
        await page.getByRole('button', { name: '次のアプリ' }).click();
        await page.getByRole('heading', { name: '世界時計', exact: true }).waitFor();
        await page.getByRole('button', { name: '前のアプリ' }).click();
      }
      await page.getByRole('button', { name: '世界時計', exact: true }).click();
      await page.getByRole('heading', { name: '世界時計', exact: true }).waitFor();
    }
    assert.deepEqual(errors, []);
    console.log(profile + ': 3 layouts, launch, timer and navigation passed');
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
