import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EMPTY_NOTEBOOK, LIMIT, continueChecklist, displayTitle, formatSelection, newNote, normalizeNotebook, noteFilename, noteMarkdown,
  queryNotebook, removeFolder, toggleChecklist, updateNote, validateNotebook,
} from '../src/apps/notebookModel.ts';

test('memo folders, pinning, soft deletion and restoration preserve body and identity', () => {
  const note = newNote('a', 10, '朝の準備', '棚のメモ', 'work');
  const next = newNote('b', 20, '旅行', '- [ ] 充電器');
  let book = { notes: [note, next], folders: [{ id: 'work', name: '仕事' }] };
  book = updateNote(book, 'a', { pinned: true });
  assert.deepEqual(queryNotebook(book.notes, 'all').map(({ id }) => id), ['a', 'b']);
  assert.deepEqual(queryNotebook(book.notes, 'pinned').map(({ id }) => id), ['a']);
  assert.deepEqual(queryNotebook(book.notes, 'work').map(({ id }) => id), ['a']);
  book = updateNote(book, 'a', { trashedAt: 30 });
  assert.deepEqual(queryNotebook(book.notes, 'all').map(({ id }) => id), ['b']);
  assert.deepEqual(queryNotebook(book.notes, 'trash').map(({ id }) => id), ['a']);
  book = updateNote(book, 'a', { trashedAt: null });
  book = removeFolder(book, 'work');
  assert.deepEqual(book.folders, []);
  assert.equal(book.notes[0].folderId, null);
  assert.equal(book.notes[0].body, '棚のメモ');
  assert.equal(book.notes[0].pinned, true);
  assert.equal(validateNotebook(book), true);
});

test('text search normalizes width and case across title and body', () => {
  const first = newNote('a', 10, '会議 Ａ', '議事録を送る');
  const second = newNote('b', 10, '会議 B', '議事録を受け取る');
  assert.deepEqual(queryNotebook([first, second], 'all', '会議 a 録').map(({ id }) => id), ['a']);
  assert.equal(displayTitle(newNote('c', 10, '   ')), '無題のメモ');
});

test('basic formatting handles empty selections, toggles inline styles and builds checklists', () => {
  assert.deepEqual(formatSelection('議事録', 0, 3, 'bold'), { body: '**議事録**', start: 2, end: 5 });
  assert.deepEqual(formatSelection('**議事録**', 2, 5, 'bold'), { body: '議事録', start: 0, end: 3 });
  assert.deepEqual(formatSelection('', 0, 0, 'italic'), { body: '*斜体*', start: 1, end: 3 });
  assert.deepEqual(formatSelection('メモ', 2, 2, 'heading'), { body: '## メモ', start: 5, end: 5 });
  assert.equal(formatSelection('朝\n夜', 0, 3, 'checklist').body, '- [ ] 朝\n- [ ] 夜');
  const checks = '- [ ] 朝\n- [x] 夜\n通常';
  assert.equal(toggleChecklist(checks, 0), '- [x] 朝\n- [x] 夜\n通常');
  assert.equal(toggleChecklist(checks, 1), '- [ ] 朝\n- [ ] 夜\n通常');
  assert.equal(toggleChecklist(checks, 2), checks);
});

test('Enter continues a checklist and an empty checklist item can end it', () => {
  assert.deepEqual(continueChecklist('- [x] 朝', 7, 7), { body: '- [x] 朝\n- [ ] ', cursor: 14 });
  assert.deepEqual(continueChecklist('- [ ] 朝\n- [ ] ', 14, 14), { body: '- [ ] 朝\n', cursor: 8 });
  assert.equal(continueChecklist('朝', 1, 1), null);
});

test('invalid imports are rejected and pre-existing damaged records are bounded safely', () => {
  const good = newNote('good', 0, '安全な本文');
  assert.equal(validateNotebook(EMPTY_NOTEBOOK), true);
  assert.equal(validateNotebook({ notes: [good], folders: [] }), true);
  assert.equal(validateNotebook({ notes: [good, good], folders: [] }), false);
  assert.equal(validateNotebook({ notes: [{ ...good, folderId: 'dangling' }], folders: [] }), false);
  assert.equal(validateNotebook({ notes: [{ ...good, body: 'a'.repeat(LIMIT.body + 1) }], folders: [] }), false);
  assert.equal(validateNotebook({ notes: [{ ...good, trashedAt: 'yesterday' }], folders: [] }), false);
  assert.equal(validateNotebook({ notes: [], folders: [{ id: 'trash', name: '衝突' }] }), false);
  assert.deepEqual(normalizeNotebook({ notes: [null, good, good], folders: [null] }), { notes: [good], folders: [] });
});

test('Markdown export preserves markup and sanitizes the download name', () => {
  const note = newNote('a', 0, 'メモ:日/週', '**予定**\n- [ ] 未完了');
  assert.equal(noteFilename(note), 'メモ_日_週.md');
  assert.equal(noteMarkdown(note), '# メモ:日/週\n\n**予定**\n- [ ] 未完了\n');
});
