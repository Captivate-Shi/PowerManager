import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { themeOrigin, type ThemeOrigin } from './theme-transition';
import { paintWallpaperEffects } from './theme';
import { prepareWallpaper, wallpaperDefaults, wallpaperFits, wallpaperPresets, type Wallpaper } from './wallpaper';
import s from './panel.module.css';
import styles from './wallpaper-editor.module.css';

function OptionRow({ label, children }: { label: string; children: ReactNode }) {
  return <div className={styles.row} role="group" aria-label={label}><span>{label}</span><div>{children}</div></div>;
}

function Range({ id, label, value, max, onPaint, onCommit, onReset }: {
  id: string; label: string; value: number; max: number; onPaint: (value: number) => void; onCommit: (value: number) => void; onReset: () => void;
}) {
  const [pending, setPending] = useState<number>();
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  function commit(next: number) {
    window.clearTimeout(timer.current);
    if (next !== value) onCommit(next);
    setPending(undefined);
  }
  const shown = pending ?? value;
  return <div className={styles.row}>
    <label htmlFor={id}>{label}</label>
    <div className={styles.slider}>
      <input id={id} type="range" min={0} max={max} value={shown} aria-valuetext={shown + '%'}
        onChange={event => {
          const next = Number(event.currentTarget.value);
          setPending(next);
          onPaint(next);
          window.clearTimeout(timer.current);
          // Coalesce keyboard repeats and pointer moves; never rewrite the image on every tick.
          timer.current = window.setTimeout(() => commit(next), 200);
        }}
        onPointerUp={() => { if (pending !== undefined) commit(pending); }}
        onBlur={() => { if (pending !== undefined) commit(pending); }} />
      <output htmlFor={id}>{shown}%</output>
      <button type="button" className={s.button} aria-label={'重置' + label} onClick={() => {
        window.clearTimeout(timer.current);
        setPending(undefined);
        onReset();
      }}>重置</button>
    </div>
  </div>;
}

export function WallpaperEditor({ current, update }: {
  current: Wallpaper; update: (change: Partial<Wallpaper>, origin?: ThemeOrigin) => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, []);
  async function importImage(file: File | undefined, origin: ThemeOrigin) {
    if (!file) return;
    const id = ++request.current;
    setBusy(true);
    setError('');
    try {
      const prepared = await prepareWallpaper(file);
      if (id === request.current) update({ ...prepared, source: 'local' }, origin);
    } catch (problem) {
      if (id === request.current) setError(problem instanceof Error ? problem.message : '无法读取图片。');
    } finally { if (id === request.current) setBusy(false); }
  }
  return <div className={styles.editor} id="custom-wallpaper-options" role="region" aria-label="自定义背景选项">
    <OptionRow label="背景图片">
      <div className={styles.gallery}>
        {wallpaperPresets.map(([id,label]) => <button type="button" key={id} className={styles.photo}
          aria-pressed={current.source === id} disabled={busy} onClick={event => { setError(''); update({ source: id }, themeOrigin(event.currentTarget)); }}>
          <img alt="" src={new URL('./wallpapers/' + id + '.webp', document.baseURI).href} /><span>{label}</span>
        </button>)}
        {current.image && <button type="button" className={styles.photo} aria-pressed={current.source === 'local'}
          disabled={busy} onClick={event => { setError(''); update({source:'local'}, themeOrigin(event.currentTarget)); }}>
          <img alt="" src={current.image} /><span>本地图片</span>
        </button>}
        <label className={styles.photo + ' ' + styles.file}>
          <i aria-hidden="true"><Plus size={17} /></i><span>{busy ? '处理中…' : '选本地图'}</span>
          <input type="file" aria-label="选择本地背景图片" disabled={busy}
            accept="image/jpeg,image/png,image/webp" onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              void importImage(file, themeOrigin(event.currentTarget.closest('label') ?? event.currentTarget));
            }} />
        </label>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </OptionRow>
    <OptionRow label="界面底色"><div className={styles.options}>
      {([['graphite','深色'],['light','浅色']] as const).map(([value,label]) =>
        <button type="button" className={s.button} key={value} aria-pressed={current.tone === value} onClick={event => update({ tone:value }, themeOrigin(event.currentTarget))}>{label}</button>)}
    </div></OptionRow>
    <OptionRow label="铺图方式"><div className={styles.options}>
      {wallpaperFits.map(([value,label]) =>
        <button type="button" className={s.button} key={value} aria-pressed={current.fit === value} onClick={() => update({ fit:value })}>{label}</button>)}
    </div></OptionRow>
    <Range id="wall-veil" label="蒙层强度" value={current.veil} max={60} onPaint={veil => paintWallpaperEffects({ ...current, veil })} onCommit={veil => update({ veil })} onReset={() => update({ veil:wallpaperDefaults.veil })} />
    <Range id="wall-edge" label="边缘渐隐" value={current.edge} max={100} onPaint={edge => paintWallpaperEffects({ ...current, edge })} onCommit={edge => update({ edge })} onReset={() => update({ edge:wallpaperDefaults.edge })} />
  </div>;
}
