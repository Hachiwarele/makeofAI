import { ArrowUpRight, FileText, Pin } from 'lucide-react';
import { displayTitle } from './notebookModel';
import { requestNotebookNote, useNotebook } from './notebookState';
import './notes-widget.css';

export default function NotesWidget({ onOpen }: { onOpen: () => void }) {
  const [book] = useNotebook();
  const notes = book.notes.filter((note) => note.trashedAt === null).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 2);
  return <div className="notes-widget">
    {notes.length
      ? <ul>{notes.map((note) => <li key={note.id}>
          <button type="button" onClick={() => { requestNotebookNote(note.id); onOpen(); }}>
            {note.pinned ? <Pin size={14} /> : <FileText size={14} />}
            <span>{displayTitle(note)}</span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </button>
        </li>)}</ul>
      : <button type="button" className="notes-widget-empty" onClick={onOpen}>
          <FileText size={17} aria-hidden="true" /> <span>メモ帳を開く</span><ArrowUpRight size={15} aria-hidden="true" />
        </button>}
  </div>;
}
