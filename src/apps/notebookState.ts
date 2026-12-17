import { useMemo } from 'react';
import { notify, readStored, updateStored, useStored } from '../state';
import { EMPTY_NOTEBOOK, LIMIT, newNote, normalizeNotebook, type Notebook } from './notebookModel';

export const NOTEBOOK_KEY = 'notebook';

let openRequest: string | null = null;

export function requestNotebookNote(id: string) {
  openRequest = id;
}

export function takeNotebookRequest() {
  const id = openRequest;
  openRequest = null;
  return id;
}

export function notebookId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function useNotebook() {
  const [raw, setRaw] = useStored(NOTEBOOK_KEY, EMPTY_NOTEBOOK);
  const value = useMemo(() => normalizeNotebook(raw), [raw]);
  const update = (mutate: (book: Notebook) => Notebook) => setRaw((old) => mutate(normalizeNotebook(old)));
  return [value, update] as const;
}

export function addNoteFromTool(title: string, text: string): string | null {
  let full = false;
  const note = newNote(notebookId(), Date.now(), title, text);
  updateStored(NOTEBOOK_KEY, EMPTY_NOTEBOOK, (value) => {
    const book = normalizeNotebook(value);
    if (book.notes.length >= LIMIT.notes) {
      full = true;
      return book;
    }
    return { ...book, notes: [note, ...book.notes] };
  });
  if (full) notify('ゴミ箱を含め、メモは1,000件まで保存できます。');
  const saved = normalizeNotebook(readStored(NOTEBOOK_KEY, EMPTY_NOTEBOOK));
  return saved.notes.some((entry) => entry.id === note.id) ? note.id : null;
}
