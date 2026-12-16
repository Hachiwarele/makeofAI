import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'app');
const target = path.join(root, 'dist');
await mkdir(target, { recursive: true });

const files = (await readdir(source, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(source, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
  .sort();
const hash = createHash('sha256');
const worker = await readFile(new URL('./worker.js', import.meta.url), 'utf8');
hash.update(worker);
let bytes = 0;
for (const file of files) {
  const content = await readFile(path.join(source, file));
  hash.update(file).update(content);
  bytes += content.length;
  const output = path.join(target, file);
  await mkdir(path.dirname(output), { recursive: true });
  await cp(path.join(source, file), output);
}
const output = worker.replace('__BUILD_ID__', hash.digest('hex').slice(0, 18))
  .replace('/* __BUILD_FILES__ */', files.map((file) => JSON.stringify('./' + file)).join(', '));
await writeFile(path.join(target, 'sw.js'), output);
console.log('Built ' + (files.length + 1) + ' files (' + Math.round((bytes + Buffer.byteLength(output)) / 1024) + ' KiB).');
