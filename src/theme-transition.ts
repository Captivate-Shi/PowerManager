import { flushSync } from 'react-dom';

export type ThemeOrigin = { x: number; y: number };
export function themeOrigin(target: HTMLElement): ThemeOrigin {
  const rect = target.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

let active: ViewTransition | undefined;
let revision = 0;

export function skipThemeTransition() { active?.skipTransition(); }

export function changeTheme(apply: () => void, origin?: ThemeOrigin) {
  const version = ++revision;
  const root = document.documentElement;
  skipThemeTransition();
  if (!origin || !document.startViewTransition || document.hidden ||
      matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) {
    apply();
    return;
  }
  const { x, y } = origin;
  const radius = Math.hypot(Math.max(x, innerWidth - x) / 1.12, Math.max(y, innerHeight - y)) + 136;
  root.style.setProperty('--skin-x', x + 'px');
  root.style.setProperty('--skin-y', y + 'px');
  root.style.setProperty('--skin-max', radius + 'px');
  root.dataset.skinTransition = '';
  const transition = document.startViewTransition(() => {
    if (version === revision) flushSync(apply);
  });
  active = transition;
  void transition.ready.catch(() => {});
  void transition.updateCallbackDone.catch(() => {});
  function finish() {
    if (active !== transition) return;
    active = undefined;
    delete root.dataset.skinTransition;
    for (const key of ['--skin-x', '--skin-y', '--skin-max']) root.style.removeProperty(key);
  }
  void transition.finished.then(finish, finish);
}
