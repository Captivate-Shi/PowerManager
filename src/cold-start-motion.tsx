import { useEffect, useRef } from 'react';
import { api } from './ui';
import type { Palette } from './theme';
import { createAmbientPaint } from './ambient-motion';
import style from './cold-start-motion.module.css';

// Native hosts keep this bit for the full process, even after retiring the
// main WebView. The fallback is for browser previews without a desktop bridge.
let previewClaimed = false;
const pendingIntro = new URLSearchParams(location.search).get('intro') === 'pending';
const introLength = 1440;
const width = 960;
const height = 600;

export function AmbientMotion({ palette, custom }: { palette: Palette; custom: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const consumed = useRef(false);
  const firstPending = useRef(pendingIntro && !custom);
  const config = useRef({ palette, custom });
  config.current = { palette, custom };

  useEffect(() => {
    const canvas = canvasRef.current!;
    const shell = canvas.parentElement!;
    const ctx = canvas.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const forced = matchMedia('(forced-colors: active)');
    const transparency = matchMedia('(prefers-reduced-transparency: reduce)');
    let timer = 0, frame = 0, retry = 0, failOpen = 0, inactive = false, pending = false, cancelled = false;
    let attempts = 0, introAt: number | null = null;
    let lastPalette: Palette | undefined;
    let paint: ReturnType<typeof createAmbientPaint> | undefined;
    let elapsed = 0, lastTick: number | null = null;

    ctx?.setTransform(width / 1280, 0, 0, height / 800, 0, 0);
    const enabled = () => !!ctx && !config.current.custom && !document.hidden &&
      !reduced.matches && !forced.matches && !transparency.matches;
    const cancelIntro = () => {
      introAt = null;
      delete shell.dataset.ambientEntering;
      delete canvas.dataset.playing;
    };
    const stopFrame = () => {
      clearTimeout(timer); cancelAnimationFrame(frame);
      timer = frame = 0; lastTick = null;
      delete canvas.dataset.ambientRunning;
      cancelIntro();
    };
    function tick(now: number) {
      frame = 0;
      if (inactive || !enabled()) return stopFrame();
      if (lastPalette !== config.current.palette) {
        if (lastPalette !== undefined) cancelIntro();
        lastPalette = config.current.palette;
        paint = createAmbientPaint(ctx!, lastPalette);
      }
      if (lastTick !== null) elapsed += Math.min(100, now - lastTick) / 1000;
      lastTick = now;
      if (introAt !== null && now - introAt >= introLength) cancelIntro();
      paint?.(elapsed, introAt === null ? null : Math.max(0, now - introAt) / 1000);
      canvas.dataset.ambientRunning = '';
      timer = window.setTimeout(() => { timer = 0; frame = requestAnimationFrame(tick); }, introAt === null ? 50 : 25);
    }
    function start() {
      if (!inactive && enabled() && !timer && !frame) frame = requestAnimationFrame(tick);
    }
    async function claim() {
      if (!pendingIntro || inactive || consumed.current || pending || document.hidden) return;
      if (!failOpen) failOpen = window.setTimeout(() => {
        cancelled = true;
        delete canvas.dataset.ambientPending;
      }, 450);
      pending = true;
      let answer: boolean | null = false;
      try {
        if (api.claimMainIntro) answer = await api.claimMainIntro();
        else { answer = !previewClaimed; previewClaimed = true; }
      } catch { /* Optional decoration must never delay the first usable frame. */ }
      pending = false;
      if (inactive) return;
      if (answer === null) {
        // Tauri creates the surface hidden and reveals it after the renderer commits.
        if (++attempts < 8 && !document.hidden) retry = window.setTimeout(() => void claim(), 45);
        return;
      }
      consumed.current = true;
      clearTimeout(failOpen);
      delete canvas.dataset.ambientPending;
      if (answer && enabled() && !cancelled) {
        introAt = performance.now();
        canvas.dataset.playing = '';
        shell.dataset.ambientEntering = '';
      }
      start();
    }
    function reconcile() {
      clearTimeout(retry);
      if (document.hidden) { attempts = 0; stopFrame(); return; }
      if (!enabled()) {
        delete canvas.dataset.ambientPending;
        stopFrame();
      } else start();
      void claim();
    }
    // Palette/background changes don't remount this component or renew the
    // boot claim. A custom background stays in charge, including on first open.
    const theme = new MutationObserver(reconcile);
    theme.observe(shell, { attributes: true, attributeFilter: ['data-theme', 'data-ambient-custom', 'data-view'] });
    const interrupt = () => { cancelled = true; delete canvas.dataset.ambientPending; cancelIntro(); };
    shell.addEventListener('pointerdown', interrupt, true);
    shell.addEventListener('keydown', interrupt, true);
    document.addEventListener('visibilitychange', reconcile);
    for (const pref of [reduced, forced, transparency]) pref.addEventListener('change', reconcile);
    frame = requestAnimationFrame(() => { frame = 0; reconcile(); });
    return () => {
      inactive = true; clearTimeout(retry); clearTimeout(failOpen); stopFrame(); theme.disconnect();
      shell.removeEventListener('pointerdown', interrupt, true);
      shell.removeEventListener('keydown', interrupt, true);
      document.removeEventListener('visibilitychange', reconcile);
      for (const pref of [reduced, forced, transparency]) pref.removeEventListener('change', reconcile);
    };
  }, []);

  return <canvas ref={canvasRef} className={style.motion} width={width} height={height}
    data-ambient-motion="" data-ambient-pending={firstPending.current ? '' : undefined} aria-hidden="true" hidden={custom} />;
}
