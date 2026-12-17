import { useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Check, HardDrive, PanelsTopLeft, Volume2, VolumeX } from 'lucide-react';
import { defaultPreferences, themes, widgetNames } from './config';
import type { Theme } from './config';
import {
  damagedWorkspace, downloadFile, exportWorkspace, MAX_BACKUP_BYTES, notify,
  playSound, primeAudio, restoreWorkspace, useStorageStatus, useStored,
} from './state';
import type { Snapshot } from './state';

const storageLabels = {
  local: 'ブラウザ内に保存', indexed: 'IndexedDB に保存', recovering: '保存領域を確認中',
  memory: '一時保存のみ', damaged: '保存データの確認が必要です',
};

export default function Settings() {
  const [prefs, setPrefs] = useStored('preferences', defaultPreferences);
  const status = useStorageStatus();
  const restore = useRef<HTMLDialogElement>(null);
  const chooser = useRef<HTMLInputElement>(null);
  const [candidate, setCandidate] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string>('');
  const [reading, setReading] = useState(false);

  async function verify(file: File | undefined) {
    if (!file || reading) return;
    setError('');
    setReading(true);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error('4 MiB 以下のバックアップを選択してください。');
      const raw = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      const { validateBackup } = await import('./backup');
      const snapshot = await validateBackup(JSON.parse(raw));
      setCandidate(snapshot);
      restore.current?.showModal();
    } catch (problem) {
      setCandidate(null);
      setError(problem instanceof SyntaxError || problem instanceof TypeError ?
        'MONO の UTF-8 バックアップを選択してください。' : problem instanceof Error ? problem.message : 'バックアップを読み込めませんでした。');
    } finally {
      setReading(false);
    }
  }

  function takeSnapshot() {
    const suffix = new Intl.DateTimeFormat('sv-SE').format(new Date());
    downloadFile('mono-' + suffix + '.json', exportWorkspace(), 'application/json;charset=utf-8');
    notify('バックアップを書き出しました。');
  }

  return (
    <article className="app-view settings-view">
      <header className="app-heading">
        <p className="app-kicker">MONO</p><h1 className="app-title">設定</h1>
      </header>
      <section className="settings-section" aria-labelledby="theme-title">
        <div className="settings-label"><h2 id="theme-title">外観</h2><p>ワークスペースの光と素材を選びます。</p></div>
        <div className="theme-choices" role="group" aria-label="テーマ">
          {themes.map(([id, name]) =>
            <button className="theme-choice" key={id} data-sample={id} type="button" aria-pressed={prefs.theme === id}
              onClick={() => setPrefs((old) => ({ ...old, theme: id as Theme }))}>
              <span className="theme-sample" aria-hidden="true"><i /><b /><em /></span>
              <span>{name}{prefs.theme === id && <Check size={15} />}</span>
            </button>,
          )}
        </div>
      </section>
      <section className="settings-section" aria-labelledby="widgets-title">
        <div className="settings-label"><h2 id="widgets-title"><PanelsTopLeft size={20} />ホーム</h2><p>表示するウィジェットを選びます。</p></div>
        <div className="settings-lines">
          {prefs.widgets.map((id) => <label className="settings-row" key={id}>
            {widgetNames[id]}<input type="checkbox" role="switch" checked={prefs.visible.includes(id)}
              onChange={(event) => {
                const checked = event.target.checked;
                setPrefs((old) => ({ ...old, visible: checked ? [...old.visible, id] : old.visible.filter((item) => item !== id) }));
              }} />
          </label>)}
          <button className="btn" type="button" onClick={() => {
            setPrefs((old) => ({ ...old, order: defaultPreferences.order, widgets: defaultPreferences.widgets }));
            notify('配置を初期状態に戻しました。');
          }}>並び順を初期状態に戻す</button>
        </div>
      </section>
      <section className="settings-section" aria-labelledby="audio-title">
        <div className="settings-label"><h2 id="audio-title">{prefs.sound ? <Volume2 size={20} /> : <VolumeX size={20} />}サウンド</h2>
          <p>操作音と終了音は、画面を開いている間に再生できます。</p></div>
        <div className="settings-lines">
          <label className="settings-row">サウンドを有効にする
            <input type="checkbox" role="switch" checked={prefs.sound} onChange={(event) => {
              const checked = event.target.checked;
              setPrefs((old) => ({ ...old, sound: checked }));
              if (checked) primeAudio();
            }} />
          </label>
          <label className="settings-row settings-volume">
            <span>音量 <output>{Math.round(prefs.volume * 100)}%</output></span>
            <input type="range" min={0} max={100} value={Math.round(prefs.volume * 100)} disabled={!prefs.sound}
              onChange={(event) => setPrefs((old) => ({ ...old, volume: Number(event.target.value) / 100 }))} />
          </label>
          <button className="btn" type="button" disabled={!prefs.sound} onClick={() => {
            primeAudio();
            setTimeout(() => playSound('done'), 50);
          }}><Volume2 size={16} />音を試す</button>
        </div>
      </section>
      <section className="settings-section" aria-labelledby="data-title">
        <div className="settings-label"><h2 id="data-title"><HardDrive size={20} />データ</h2><p>{storageLabels[status]}</p></div>
        <div className="settings-lines">
          <p className="settings-text">予定やメモは端末内に保存されます。機種変更やデータの消去に備えて、バックアップを書き出せます。</p>
          <div className="settings-buttons">
            <button type="button" className="btn" onClick={takeSnapshot}><ArrowDownToLine size={17} />書き出す</button>
            <button type="button" className="btn" disabled={reading} onClick={() => chooser.current?.click()}>
              <ArrowUpFromLine size={17} />{reading ? '確認中…' : 'バックアップを復元'}
            </button>
          </div>
          <input ref={chooser} type="file" accept=".json,application/json" className="visually-hidden" tabIndex={-1}
            onChange={(event) => { void verify(event.target.files?.[0]); event.target.value = ''; }} />
          {error && <p role="alert" className="inline-error">{error}</p>}
          {damagedWorkspace() && <button className="btn" type="button"
            onClick={() => downloadFile('mono-recovery.json', damagedWorkspace() ?? '', 'application/json')}>読み込めなかったデータを保存</button>}
        </div>
      </section>
      <section className="settings-section" aria-labelledby="install-title">
        <div className="settings-label"><h2 id="install-title">ホーム画面に追加</h2></div>
        <p className="settings-text">iPhone では Safari の共有メニューから「ホーム画面に追加」を選びます。オフラインで使うには、オンラインで一度 MONO を開いてください。</p>
      </section>
      <dialog ref={restore} className="mono-dialog" aria-labelledby="restore-title" onClose={() => setCandidate(null)}>
        <h2 id="restore-title">バックアップを復元</h2>
        <p>現在のデータと設定を、選んだファイルの内容で置き換えます。</p>
        <div className="dialog-actions">
          <button className="btn" type="button" onClick={() => restore.current?.close()}>キャンセル</button>
          <button className="btn primary" type="button" onClick={() => {
            if (candidate && restoreWorkspace(candidate)) {
              restore.current?.close();
              notify('バックアップを復元しました。');
            }
          }}>置き換えて復元</button>
        </div>
      </dialog>
    </article>
  );
}
