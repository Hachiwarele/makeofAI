export interface NotebookNote {
  id: string;
  title: string;
  body: string;
  folderId: string | null;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
  trashedAt: number | null;
}

export interface NoteFolder {
  id: string;
  name: string;
}

export interface Notebook {
  notes: NotebookNote[];
  folders: NoteFolder[];
}

export type Format = 'bold' | 'italic' | 'heading' | 'checklist';

export const LIMIT = { notes: 1_000, folders: 50, body: 60_000, title: 100, folderName: 36 };
export const EMPTY_NOTEBOOK: Notebook = { notes: [], folders: [] };
export const UNTITLED = '無題のメモ';

const timestamp = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 8.64e15;

const object = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;

const smartCollections = ['all', 'pinned', 'trash'];

function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(value);
}

export function normalizeNotebook(value: unknown): Notebook {
  const raw = object(value);
  if (!raw) return EMPTY_NOTEBOOK;
  const folders: NoteFolder[] = [];
  const folderIds = new Set<string>();
  for (const value of (Array.isArray(raw.folders) ? raw.folders : []).slice(0, LIMIT.folders)) {
    const folder = object(value);
    if (!folder || !validId(folder.id) || smartCollections.includes(folder.id) || folderIds.has(folder.id) || typeof folder.name !== 'string') continue;
    const name = folder.name.trim().slice(0, LIMIT.folderName);
    if (!name) continue;
    folders.push({ id: folder.id, name });
    folderIds.add(folder.id);
  }
  const notes: NotebookNote[] = [];
  const noteIds = new Set<string>();
  for (const value of (Array.isArray(raw.notes) ? raw.notes : []).slice(0, LIMIT.notes)) {
    const note = object(value);
    if (!note || !validId(note.id) || noteIds.has(note.id) || typeof note.title !== 'string' || typeof note.body !== 'string') continue;
    notes.push({
      id: note.id,
      title: note.title.slice(0, LIMIT.title),
      body: note.body.slice(0, LIMIT.body),
      folderId: typeof note.folderId === 'string' && folderIds.has(note.folderId) ? note.folderId : null,
      pinned: note.pinned === true,
      createdAt: timestamp(note.createdAt) ? note.createdAt : 0,
      updatedAt: timestamp(note.updatedAt) ? note.updatedAt : 0,
      trashedAt: timestamp(note.trashedAt) ? note.trashedAt : null,
    });
    noteIds.add(note.id);
  }
  return { notes, folders };
}

export function validateNotebook(value: unknown): value is Notebook {
  const raw = object(value);
  if (!raw || !Array.isArray(raw.notes) || !Array.isArray(raw.folders)) return false;
  if (raw.notes.length > LIMIT.notes || raw.folders.length > LIMIT.folders) return false;
  const folderIds = new Set<string>();
  for (const value of raw.folders) {
    const folder = object(value);
    if (!folder || !validId(folder.id) || smartCollections.includes(folder.id) || folderIds.has(folder.id) ||
        typeof folder.name !== 'string' || !folder.name.trim() || folder.name.length > LIMIT.folderName) return false;
    folderIds.add(folder.id);
  }
  const noteIds = new Set<string>();
  for (const value of raw.notes) {
    const note = object(value);
    if (!note || !validId(note.id) || noteIds.has(note.id) || typeof note.title !== 'string' || note.title.length > LIMIT.title ||
        typeof note.body !== 'string' || note.body.length > LIMIT.body || typeof note.pinned !== 'boolean' ||
        (note.folderId !== null && (typeof note.folderId !== 'string' || !folderIds.has(note.folderId))) ||
        !timestamp(note.createdAt) || !timestamp(note.updatedAt) ||
        (note.trashedAt !== null && !timestamp(note.trashedAt))) return false;
    noteIds.add(note.id);
  }
  return true;
}

export function newNote(id: string, at: number, title = '', body = '', folderId: string | null = null): NotebookNote {
  return {
    id, title: title.slice(0, LIMIT.title), body: body.slice(0, LIMIT.body), folderId,
    pinned: false, createdAt: at, updatedAt: at, trashedAt: null,
  };
}

export const displayTitle = (note: NotebookNote): string => note.title.trim() || UNTITLED;

export function noteExcerpt(body: string): string {
  for (const [line] of body.matchAll(/[^\r\n]+/gu)) {
    const excerpt = line.replace(/^(?:#{1,3}\s+|[-*]\s+\[[ xX]\]\s*|[-*]\s+)/u, '').replace(/[*`]/gu, '').trim();
    if (excerpt) return excerpt;
  }
  return '';
}

export function queryNotebook(notes: NotebookNote[], collection: string, query = ''): NotebookNote[] {
  const words = query.normalize('NFKC').toLocaleLowerCase('ja-JP').trim().split(/\s+/u).filter(Boolean);
  return notes.filter((note) => {
    if (collection === 'trash' ? note.trashedAt === null : note.trashedAt !== null) return false;
    if (collection === 'pinned' && !note.pinned) return false;
    if (!smartCollections.includes(collection) && note.folderId !== collection) return false;
    if (!words.length) return true;
    const text = (displayTitle(note) + '\n' + note.body).normalize('NFKC').toLocaleLowerCase('ja-JP');
    return words.every((word) => text.includes(word));
  }).sort((a, b) => collection === 'trash'
    ? (b.trashedAt ?? 0) - (a.trashedAt ?? 0)
    : Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
}

export function updateNote(book: Notebook, id: string, patch: Partial<NotebookNote>): Notebook {
  return {
    ...book,
    notes: book.notes.map((note) => note.id === id ? { ...note, ...patch } : note),
  };
}

export function removeFolder(book: Notebook, id: string): Notebook {
  return {
    folders: book.folders.filter((folder) => folder.id !== id),
    notes: book.notes.map((note) => note.folderId === id ? { ...note, folderId: null } : note),
  };
}

export const CHECKLIST = /^([ \t]*[-*]\s+\[)([ xX])(\]\s?)(.*)$/u;

export function toggleChecklist(body: string, index: number): string {
  const lines = body.split('\n');
  if (!lines[index]) return body;
  lines[index] = lines[index].replace(CHECKLIST, (_match, prefix: string, checked: string, suffix: string, label: string) =>
    prefix + (checked === ' ' ? 'x' : ' ') + suffix + label);
  return lines.join('\n');
}

export function continueChecklist(body: string, start: number, end: number): { body: string; cursor: number } | null {
  if (start !== end) return null;
  const previous = body.lastIndexOf('\n', start - 1);
  const lineStart = previous + 1;
  const next = body.indexOf('\n', start);
  const lineEnd = next < 0 ? body.length : next;
  const line = body.slice(lineStart, lineEnd);
  const match = CHECKLIST.exec(line);
  if (!match) return null;
  const label = match[4] ?? '';
  const markerLength = line.length - label.length;
  if (start < lineStart + markerLength) return null;
  if (!label.trim()) {
    return { body: body.slice(0, lineStart) + body.slice(lineEnd), cursor: lineStart };
  }
  const prefix = match[1] ?? '- [';
  const insert = '\n' + prefix + ' ] ';
  return { body: body.slice(0, start) + insert + body.slice(start), cursor: start + insert.length };
}

export function formatSelection(body: string, start: number, end: number, format: Format) {
  let before = body.slice(0, start);
  let after = body.slice(end);
  let selected = body.slice(start, end);
  if (format === 'bold' || format === 'italic') {
    const marker = format === 'bold' ? '**' : '*';
    if (selected && before.endsWith(marker) && after.startsWith(marker)) {
      before = before.slice(0, -marker.length);
      after = after.slice(marker.length);
      return { body: before + selected + after, start: before.length, end: before.length + selected.length };
    }
    selected ||= format === 'bold' ? '太字' : '斜体';
    return {
      body: before + marker + selected + marker + after,
      start: before.length + marker.length,
      end: before.length + marker.length + selected.length,
    };
  }

  const marker = format === 'heading' ? '## ' : '- [ ] ';
  const lineStart = before.lastIndexOf('\n') + 1;
  const prefix = before.slice(lineStart);
  before = before.slice(0, lineStart);
  if (format === 'checklist') {
    const content = (prefix + selected).split('\n').map((line) => CHECKLIST.test(line) ? line : marker + line).join('\n');
    const cursor = before.length + content.length;
    return { body: before + content + after, start: cursor, end: cursor };
  }
  const content = prefix.startsWith(marker) ? prefix + selected : marker + prefix + selected;
  const cursor = before.length + content.length;
  return { body: before + content + after, start: cursor, end: cursor };
}

export function noteMarkdown(note: NotebookNote): string {
  return '# ' + displayTitle(note).replace(/[\r\n]+/gu, ' ') + '\n\n' + note.body + '\n';
}

export function noteFilename(note: NotebookNote): string {
  const safeTitle = displayTitle(note).replace(/[<>:"/\\|?*\p{Cc}]/gu, '_').replace(/^\.+|[. ]+$/gu, '');
  return (safeTitle || 'MONOメモ') + '.md';
}
