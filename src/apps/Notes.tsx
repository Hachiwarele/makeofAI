import { useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import {
  Archive, ArrowDownToLine, ArrowLeft, Bold, ChevronDown, Folder,
  FolderPlus, Heading2, Italic, ListChecks, NotebookPen, Pencil, Pin, PinOff, Plus, RotateCcw, Search, Trash2, X,
} from 'lucide-react';
import { downloadFile, notify } from '../state';
import {
  CHECKLIST, LIMIT, UNTITLED, continueChecklist, displayTitle, formatSelection, newNote, noteExcerpt, noteFilename, noteMarkdown,
  queryNotebook, removeFolder, toggleChecklist, updateNote, type Format, type NoteFolder, type NotebookNote,
} from './notebookModel';
import { notebookId, takeNotebookRequest, useNotebook } from './notebookState';
import './notes.css';

const longDate = new Intl.DateTimeFormat('ja-JP', { year: 'numeric', month: 'long', day: 'numeric' });
const shortDate = new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric' });
const noteFormats = [
  { value: 'bold', label: '太字', Icon: Bold },
  { value: 'italic', label: '斜体', Icon: Italic },
  { value: 'heading', label: '見出し', Icon: Heading2 },
  { value: 'checklist', label: 'チェック項目', Icon: ListChecks },
] satisfies { value: Format; label: string; Icon: typeof Bold }[];
const collections = [
  { id: 'all', name: 'すべて', Icon: Archive },
  { id: 'pinned', name: 'ピン留め', Icon: Pin },
  { id: 'trash', name: 'ゴミ箱', Icon: Trash2 },
];
const NOTES_PAGE_SIZE = 60;
type FocusTarget = 'title' | 'back' | null;

type NotesModal =
  | { kind: 'folder-add' }
  | { kind: 'folder-rename' | 'folder-delete'; folder: NoteFolder }
  | { kind: 'note-delete'; note: NotebookNote };

function inlineText(text: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/u)
    .map((part, index) => {
      if (index % 2 === 0) return part;
      if (part.startsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
      if (part.startsWith('*')) return <em key={index}>{part.slice(1, -1)}</em>;
      return <code key={index}>{part.slice(1, -1)}</code>;
    });
}

function NotePreview({ body, onToggle }: { body: string; onToggle?: (line: number) => void }) {
  if (!body.trim()) return <p className="notes-placeholder">本文はまだありません。</p>;
  return <article className="notes-body-preview" aria-label="メモ本文">
    {body.split('\n').map((line, index) => {
      const box = CHECKLIST.exec(line);
      if (box) {
        const checked = box[2] !== ' ';
        return <label key={index} className={'notes-check-line' + (checked ? ' is-checked' : '')}>
          <input type="checkbox" checked={checked} disabled={!onToggle} aria-label={box[4]?.trim() || 'チェック項目 ' + (index + 1)}
            onChange={() => onToggle?.(index)} />
          <span>{inlineText(box[4] ?? '') || null}</span>
        </label>;
      }
      const heading = /^#{1,3} (.+)$/u.exec(line);
      if (heading) return <h3 key={index}>{inlineText(heading[1] ?? '')}</h3>;
      if (/^[-*] /u.test(line)) return <div key={index} className="notes-preview-bullet"><span aria-hidden="true">•</span>{inlineText(line.slice(2))}</div>;
      return line ? <p key={index}>{inlineText(line)}</p> : <div key={index} className="notes-preview-space" aria-hidden="true" />;
    })}
  </article>;
}

function NotebookDialog({ settings, onClose, onSubmit, error }: {
  settings: NotesModal;
  onClose: () => void;
  onSubmit: (value?: string) => void;
  error: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  const rename = settings.kind === 'folder-rename';
  const folderForm = settings.kind === 'folder-add' || rename;
  const title = settings.kind === 'folder-add' ? 'フォルダを作成' :
    rename ? 'フォルダ名を変更' : settings.kind === 'folder-delete' ? 'フォルダを削除' : 'メモを完全に削除';
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get('folder-title');
    onSubmit(typeof name === 'string' ? name : undefined);
  }
  return <dialog className="notes-dialog" ref={dialogRef} aria-labelledby="notes-dialog-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <form onSubmit={submit}>
      <header>
        <h2 id="notes-dialog-title">{title}</h2>
        <button className="notes-icon" type="button" aria-label="閉じる" onClick={onClose}><X size={18} /></button>
      </header>
      {folderForm
        ? <label className="notes-dialog-field">フォルダ名
            <input autoComplete="off" name="folder-title" maxLength={LIMIT.folderName} required autoFocus defaultValue={rename ? settings.folder.name : ''} />
          </label>
        : <p>{settings.kind === 'folder-delete'
            ? '「' + settings.folder.name + '」を削除します。フォルダ内のメモは「すべて」に残ります。'
            : '「' + (settings.kind === 'note-delete' ? displayTitle(settings.note) : '') + '」とその本文を削除します。この操作は取り消せません。'}</p>}
      {error && <p className="notes-error" role="alert">{error}</p>}
      <footer>
        <button className="btn" type="button" onClick={onClose}>キャンセル</button>
        <button className={'btn ' + (folderForm ? 'primary' : 'notes-danger')} type="submit">
          {settings.kind === 'folder-add' ? '作成' : rename ? '変更' : '削除'}
        </button>
      </footer>
    </form>
  </dialog>;
}

function NoteEditor({ note, folders, onPatch, onDelete, onRestore, onBack, focusTarget, onFocusHandled }: {
  note: NotebookNote;
  folders: NoteFolder[];
  onPatch: (values: Partial<NotebookNote>) => void;
  onDelete: () => void;
  onRestore: () => void;
  onBack: () => void;
  focusTarget: FocusTarget;
  onFocusHandled: () => void;
}) {
  const [preview, setPreview] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const allowEdit = note.trashedAt === null;
  const checklist = useMemo(() => note.body.split('\n').map((line) => CHECKLIST.exec(line)).filter((line) => line !== null), [note.body]);
  const completedChecks = checklist.filter((line) => line[2] !== ' ').length;
  useEffect(() => {
    if (!focusTarget) return;
    if (focusTarget === 'title') titleRef.current?.focus();
    if (focusTarget === 'back' && backRef.current?.getClientRects().length) backRef.current.focus();
    onFocusHandled();
  }, [focusTarget, onFocusHandled]);

  function format(style: Format) {
    const field = bodyRef.current;
    if (!field) return;
    const next = formatSelection(note.body, field.selectionStart, field.selectionEnd, style);
    if (next.body.length > LIMIT.body) {
      notify('本文は60,000文字まで入力できます。');
      return;
    }
    onPatch({ body: next.body });
    field.focus();
    requestAnimationFrame(() => field.setSelectionRange(next.start, next.end));
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || event.altKey) return;
    if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      const field = event.currentTarget;
      const next = continueChecklist(note.body, field.selectionStart, field.selectionEnd);
      if (next && next.body.length <= LIMIT.body) {
        event.preventDefault();
        onPatch({ body: next.body });
        requestAnimationFrame(() => field.setSelectionRange(next.cursor, next.cursor));
      }
      return;
    }
    if (!event.ctrlKey && !event.metaKey) return;
    const key = event.key.toLowerCase();
    if (key === 'b' || key === 'i') {
      event.preventDefault();
      format(key === 'b' ? 'bold' : 'italic');
    }
  }

  return <section className="notes-editor" aria-label="メモの詳細">
    <div className="notes-editor-chrome">
      <div className="notes-editor-date">
        <button ref={backRef} className="notes-icon notes-back" type="button" aria-label="メモ一覧に戻る" onClick={onBack}><ArrowLeft size={19} /></button>
        <time dateTime={new Date(note.updatedAt).toISOString()}>{longDate.format(note.updatedAt)}</time>
      </div>
      <div className="notes-editor-actions">
        {allowEdit
          ? <button className="notes-icon" type="button" aria-label="メモのピン留め"
              aria-pressed={note.pinned} title={note.pinned ? 'ピン留めを解除' : 'ピン留め'}
              onClick={() => onPatch({ pinned: !note.pinned })}>
              {note.pinned ? <PinOff size={18} /> : <Pin size={18} />}
            </button>
          : <button className="notes-icon" type="button" aria-label="メモを復元" title="メモを復元" onClick={onRestore}><RotateCcw size={18} /></button>}
        <button className="notes-icon" type="button" aria-label="メモを書き出す" title="Markdownで書き出す"
          onClick={() => { downloadFile(noteFilename(note), noteMarkdown(note), 'text/markdown;charset=utf-8'); notify('メモを書き出しました。'); }}>
          <ArrowDownToLine size={18} />
        </button>
        <button className="notes-icon notes-archive-action" type="button" aria-label={allowEdit ? 'ゴミ箱に移動' : '完全に削除'}
          title={allowEdit ? 'ゴミ箱に移動' : '完全に削除'} onClick={onDelete}><Trash2 size={18} /></button>
      </div>
    </div>

    <div className="notes-paper">
      {allowEdit
        ? <input className="notes-note-title" ref={titleRef} aria-label="メモのタイトル" placeholder={UNTITLED} value={note.title}
            maxLength={LIMIT.title} onChange={(event) => onPatch({ title: event.currentTarget.value })} />
        : <h2 className="notes-note-title">{displayTitle(note)}</h2>}
      {allowEdit && <div className="notes-paper-toolbar">
        <div className="notes-format" role="group" aria-label="文字装飾">
          {noteFormats.map(({ value, label, Icon }) =>
            <button key={value} className="notes-icon" type="button" aria-label={label} title={label}
              disabled={preview} onPointerDown={(event) => { if (event.pointerType === 'mouse') event.preventDefault(); }}
              onClick={() => format(value)}><Icon size={17} /></button>)}
        </div>
        <div className="notes-mode" role="group" aria-label="表示モード">
          <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>編集</button>
          <button type="button" aria-pressed={preview} onClick={() => setPreview(true)}>プレビュー</button>
        </div>
      </div>}
      {allowEdit && !preview
        ? <textarea className="notes-writing" ref={bodyRef} aria-label="メモの本文" value={note.body} placeholder="ここに書く"
            maxLength={LIMIT.body} onChange={(event) => onPatch({ body: event.currentTarget.value })} onKeyDown={keyDown} />
        : <NotePreview body={note.body} onToggle={allowEdit ? (line) => onPatch({ body: toggleChecklist(note.body, line) }) : undefined} />}
    </div>

    <footer className="notes-editor-footer">
      {allowEdit
        ? <label className="notes-move"><Folder size={16} aria-hidden="true" /><select aria-label="メモのフォルダ" value={note.folderId ?? ''} onChange={(event) => onPatch({ folderId: event.currentTarget.value || null })}>
              <option value="">フォルダなし</option>
              {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
            </select>
          </label>
        : <span className="notes-editor-footer-msg"><Trash2 size={14} aria-hidden="true" /> ゴミ箱に保管中</span>}
      <div className="notes-editor-metrics">
        {checklist.length > 0 && (allowEdit
          ? <button type="button" className="notes-check-progress" aria-label={'チェックリストを表示、' + completedChecks + '件完了、全' + checklist.length + '件'}
              onClick={() => setPreview(true)}>
                <ListChecks size={16} aria-hidden="true" />{completedChecks}/{checklist.length}
            </button>
          : <span>{completedChecks}/{checklist.length}件完了</span>)}
        <span>{note.body.length.toLocaleString('ja-JP')}文字</span>
      </div>
    </footer>
  </section>;
}

export default function Notes() {
  const [book, setBook] = useNotebook();
  const [collection, setCollection] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [focusTarget, setFocusTarget] = useState<FocusTarget>(null);
  const [visibleLimit, setVisibleLimit] = useState(NOTES_PAGE_SIZE);
  const listRef = useRef<HTMLUListElement>(null);
  const [modal, setModal] = useState<NotesModal | null>(null);
  const [modalError, setModalError] = useState('');
  const search = useDeferredValue(query);
  const visibleNotes = useMemo(() => queryNotebook(book.notes, collection, search), [book.notes, collection, search]);
  const selected = book.notes.find((note) => note.id === selectedId && (collection === 'trash'
    ? note.trashedAt !== null : note.trashedAt === null)) ?? (editing ? undefined : visibleNotes[0]);
  const activeFolder = book.folders.find((folder) => folder.id === collection);
  const collectionName = activeFolder?.name ?? collections.find((scope) => scope.id === collection)?.name ?? 'すべて';

  useEffect(() => {
    const requestedNote = takeNotebookRequest();
    if (requestedNote) {
      setSelectedId(requestedNote);
      setEditing(true);
      setFocusTarget('back');
    }
  }, []);

  function choose(scope: string) {
    setCollection(scope);
    setQuery('');
    setSelectedId(null);
    setEditing(false);
    setVisibleLimit(NOTES_PAGE_SIZE);
  }

  function openNote(id: string, target: FocusTarget = 'back') {
    setSelectedId(id);
    setEditing(true);
    setFocusTarget(target);
  }

  function goBack() {
    setEditing(false);
    requestAnimationFrame(() => {
      const button = [...(listRef.current?.querySelectorAll('button') ?? [])].find((entry) => entry.dataset.noteId === selected?.id);
      button?.focus();
    });
  }

  function createNote() {
    if (book.notes.length >= LIMIT.notes) {
      notify('ゴミ箱を含め、メモは1,000件まで保存できます。');
      return;
    }
    const note = newNote(notebookId(), Date.now(), '', '', activeFolder?.id ?? null);
    setBook((old) => old.notes.length >= LIMIT.notes ? old : { ...old, notes: [note, ...old.notes] });
    if (!activeFolder) setCollection('all');
    setQuery('');
    openNote(note.id, 'title');
  }

  function showModal(settings: NotesModal) {
    setModalError('');
    setModal(settings);
  }

  function alterNote(note: NotebookNote, patch: Partial<NotebookNote>) {
    setBook((old) => updateNote(old, note.id, { ...patch, updatedAt: Date.now() }));
    if (patch.folderId !== undefined && activeFolder && patch.folderId !== activeFolder.id) {
      setCollection(patch.folderId ?? 'all');
      setQuery('');
    }
    if (patch.pinned === false && collection === 'pinned') setCollection('all');
  }

  function archiveNote(note: NotebookNote) {
    if (note.trashedAt !== null) {
      showModal({ kind: 'note-delete', note });
      return;
    }
    setBook((old) => updateNote(old, note.id, { trashedAt: Date.now() }));
    setEditing(false);
    setSelectedId(null);
    notify('メモをゴミ箱に移動しました。');
  }

  function restoreNote(note: NotebookNote) {
    setBook((old) => updateNote(old, note.id, { trashedAt: null }));
    setCollection(note.folderId ?? 'all');
    setSelectedId(note.id);
    setQuery('');
    notify('メモを復元しました。');
  }

  function submitModal(value?: string) {
    if (!modal) return;
    if (modal.kind === 'folder-add' || modal.kind === 'folder-rename') {
      const name = value?.trim();
      if (!name) { setModalError('フォルダ名を入力してください。'); return; }
      const id = modal.kind === 'folder-rename' ? modal.folder.id : notebookId();
      if (book.folders.some((folder) => folder.id !== id && folder.name.normalize('NFKC') === name.normalize('NFKC'))) {
        setModalError('同じ名前のフォルダがあります。');
        return;
      }
      if (modal.kind === 'folder-add') {
        if (book.folders.length >= LIMIT.folders) { setModalError('フォルダは50件まで作成できます。'); return; }
        setBook((old) => ({ ...old, folders: [...old.folders, { id, name }] }));
        choose(id);
      } else setBook((old) => ({ ...old, folders: old.folders.map((folder) => folder.id === id ? { id, name } : folder) }));
    } else if (modal.kind === 'folder-delete') {
      setBook((old) => removeFolder(old, modal.folder.id));
      choose('all');
      notify('フォルダを削除しました。');
    } else if (modal.kind === 'note-delete') {
      setBook((old) => ({ ...old, notes: old.notes.filter((note) => note.id !== modal.note.id) }));
      setEditing(false);
      setSelectedId(null);
      notify('メモを完全に削除しました。');
    }
    setModal(null);
  }

  return <section className="app-view notes-view" data-editing={Boolean(editing && selected)}>
    <header className="notes-top">
      <div>
        <h1 className="app-title">メモ帳</h1>
      </div>
      <div className="notes-top-actions">
        <button className="notes-icon" type="button" title="すべてのメモを書き出す" aria-label="すべてのメモを書き出す"
          onClick={() => { downloadFile('mono-notebook.json', JSON.stringify(book, null, 2), 'application/json'); notify('メモ帳を書き出しました。'); }}>
          <ArrowDownToLine size={20} />
        </button>
        <button className="btn primary notes-create" type="button" onClick={createNote}><Plus size={19} /> 新規メモ</button>
      </div>
    </header>

    <div className="notes-collections">
      <nav className="notes-scopes" aria-label="メモの分類">
        {collections.map(({ name, id, Icon }) =>
          <button type="button" key={id} aria-current={collection === id ? 'page' : undefined} onClick={() => choose(id)}>
            <Icon size={16} aria-hidden="true" />{name}
          </button>)}
      </nav>
      <div className="notes-folders">
        <label className="notes-folder-picker">
          <Folder size={16} aria-hidden="true" />
          <select aria-label="フォルダで絞り込む" value={activeFolder?.id ?? ''} onChange={(event) => choose(event.currentTarget.value || 'all')}>
            <option value="">フォルダ</option>
            {book.folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
          </select>
          <ChevronDown size={13} aria-hidden="true" />
        </label>
        <button className="notes-icon" type="button" title="フォルダを作成" aria-label="フォルダを作成"
          onClick={() => showModal({ kind: 'folder-add' })}><FolderPlus size={18} /></button>
      </div>
    </div>

    <div className="notes-desk">
      <aside className="notes-index" aria-label="メモ一覧">
        <header className="notes-index-head">
          <div className="notes-index-title">
            <h2>{collectionName}</h2>
            {activeFolder && <div className="notes-folder-actions">
              <button className="notes-icon" type="button" aria-label="フォルダ名を変更" title="フォルダ名を変更"
                onClick={() => showModal({ kind: 'folder-rename', folder: activeFolder })}><Pencil size={16} /></button>
              <button className="notes-icon" type="button" aria-label="フォルダを削除" title="フォルダを削除"
                onClick={() => showModal({ kind: 'folder-delete', folder: activeFolder })}><Trash2 size={16} /></button>
            </div>}
          </div>
          <div className="notes-find">
            <Search size={16} aria-hidden="true" />
            <input type="search" aria-label="メモを検索" value={query} onChange={(event) => {
                setQuery(event.currentTarget.value);
                setSelectedId(null);
                setEditing(false);
                setVisibleLimit(NOTES_PAGE_SIZE);
              }}
              maxLength={150} placeholder="メモを検索" />
            {query && <button className="notes-icon" type="button" aria-label="検索をクリア" onClick={() => setQuery('')}><X size={15} /></button>}
          </div>
          <p className="notes-count" aria-live="polite">{visibleNotes.length}件</p>
        </header>
        {visibleNotes.length > 0
          ? <ul className="notes-items" ref={listRef}>{visibleNotes.slice(0, visibleLimit).map((note) =>
              <li key={note.id}>
                <button type="button" data-note-id={note.id} aria-current={note.id === selected?.id ? 'true' : undefined} onClick={() => openNote(note.id)}>
                  <span className="notes-item-top">
                    <strong>{displayTitle(note)}</strong>
                    {note.pinned && <Pin size={14} aria-label="ピン留め済み" />}
                  </span>
                  <span className="notes-item-bottom">
                    <time dateTime={new Date(note.updatedAt).toISOString()}>{shortDate.format(note.updatedAt)}</time>
                    <span>{noteExcerpt(note.body) || '本文なし'}</span>
                  </span>
                </button>
              </li>)}
              {visibleNotes.length > visibleLimit && <li className="notes-more">
                <button type="button" onClick={() => {
                  setVisibleLimit((limit) => limit + NOTES_PAGE_SIZE);
                  requestAnimationFrame(() => listRef.current?.querySelectorAll<HTMLButtonElement>('button[data-note-id]')[visibleLimit]?.focus());
                }}>さらに表示</button>
              </li>}
            </ul>
          : <p className="notes-list-empty">{query.trim() ? '一致するメモはありません' :
              collection === 'trash' ? 'ゴミ箱は空です' :
              collection === 'pinned' ? 'ピン留めされたメモはありません' : 'メモはまだありません'}</p>}
      </aside>
      {selected
        ? <NoteEditor key={selected.id} note={selected} folders={book.folders} onPatch={(patch) => alterNote(selected, patch)}
            onDelete={() => archiveNote(selected)} onRestore={() => restoreNote(selected)} onBack={goBack}
            focusTarget={focusTarget} onFocusHandled={() => setFocusTarget(null)} />
        : <section className="notes-empty" aria-label="メモの詳細">
            <div className="notes-empty-mark"><NotebookPen size={36} strokeWidth={1} aria-hidden="true" /></div>
            <p>{collection === 'trash' ? '削除したメモはここから復元できます' :
              visibleNotes.length ? '一覧からメモを選択' : 'メモを選択するとここに表示されます'}</p>
          </section>}
    </div>
    {modal && <NotebookDialog settings={modal} error={modalError} onClose={() => setModal(null)} onSubmit={submitModal} />}
  </section>;
}

export { default as NotesWidget } from './NotesWidget';
