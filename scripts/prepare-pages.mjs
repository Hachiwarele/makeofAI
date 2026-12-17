// The root copies are GitHub Pages artifacts. Editable files stay in src/ and public/.
import { cp, rm, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const output = new URL('dist/', root);
for (const directory of ['assets', 'icons']) {
  await rm(new URL(directory, root), { force: true, recursive: true });
  await cp(new URL(directory, output), new URL(directory, root), { recursive: true });
}
for (const file of ['index.html', 'mono.webmanifest', 'sw.js', 'third-party-licenses.txt']) {
  await cp(new URL(file, output), new URL(file, root));
}
await writeFile(new URL('.nojekyll', root), '');
