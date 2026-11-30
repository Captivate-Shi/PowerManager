import { wallpaperEffects, wallpaperForeground, wallpaperShade, wallpaperVariables, type Wallpaper } from "./wallpaper";
export const palettes = [['graphite', '石墨白'], ['ice', '冰蓝灰'], ['warm', '暖钛灰'], ['light', '雾白']] as const;
export type Palette = typeof palettes[number][0];
export const paletteKey = 'yudian.appearance.palette';

export function readPalette(): Palette {
  try {
    const value = localStorage.getItem(paletteKey);
    return palettes.find(([id]) => id === value)?.[0] ?? 'graphite';
  } catch { return 'graphite'; }
}

export function applyPalette(palette: Palette) {
  // Radix portals are mounted under body, outside the Dashboard subtree.
  document.documentElement.dataset.mainTheme = palette;
}

export function savePalette(palette: Palette) {
  try { localStorage.setItem(paletteKey, palette); } catch { /* The current window still keeps the choice. */ }
}

export function paintWallpaperEffects(wallpaper: Wallpaper) {
  const root = document.documentElement;
  root.dataset.wallForeground = wallpaperForeground(wallpaper);
  root.dataset.wallShade = wallpaperShade(wallpaper);
  const style = root.style;
  for (const [key, value] of Object.entries(wallpaperEffects(wallpaper))) style.setProperty(key, value);
}

const wallVariables = ['--wall-image', '--wall-veil', '--edge-alpha', '--edge-x', '--edge-y'];
export function applyAppearance(palette: Palette, wallpaper: Wallpaper, surface: string) {
  applyPalette(wallpaper.enabled ? wallpaper.tone : palette);
  const root = document.documentElement;
  if (wallpaper.enabled && (surface === 'main' || surface === 'tray')) {
    root.dataset.wallFit = wallpaper.fit;
    root.toggleAttribute('data-wall-local', wallpaper.source === 'local');
    root.dataset.wallForeground = wallpaperForeground(wallpaper);
    root.dataset.wallShade = wallpaperShade(wallpaper);
    for (const [key, value] of Object.entries(wallpaperVariables(wallpaper))) {
      if (root.style.getPropertyValue(key) !== value) root.style.setProperty(key, value);
    }
  } else if (root.dataset.wallFit !== undefined) {
    delete root.dataset.wallFit;
    delete root.dataset.wallLocal;
    delete root.dataset.wallForeground;
    delete root.dataset.wallShade;
    for (const key of wallVariables) root.style.removeProperty(key);
  }
}
