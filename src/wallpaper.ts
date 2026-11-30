export const wallpaperKey = 'yudian.appearance.wallpaper.v1';
export const wallpaperPresets = [['night', '星空'], ['snow', '雪山'], ['city', '街景']] as const;
export const wallpaperFits = [['cover', '等比铺满'], ['tile', '重复平铺'], ['bottom', '底部铺图']] as const;
type Preset = typeof wallpaperPresets[number][0];
export interface Wallpaper {
  enabled: boolean;
  tone: 'graphite' | 'light';
  source: Preset | 'local';
  image?: string;
  localBrightness?: number;
  fit: typeof wallpaperFits[number][0];
  veil: number;
  edge: number;
}
export const wallpaperDefaults: Wallpaper = { enabled: false, tone: 'light', source: 'night', fit: 'cover', veil: 0, edge: 35 };
const maxDataLength = 800_000;
const acceptedTypes = ['image/webp', 'image/jpeg', 'image/png'];
const localImage = (image: unknown): image is string => typeof image === 'string'
  && image.length <= maxDataLength && /^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(image);
const percent = (value: unknown, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(0, Math.round(value))) : fallback;
export function normalizeWallpaper(value: unknown): Wallpaper {
  if (!value || typeof value !== 'object') return { ...wallpaperDefaults };
  const v = value as Partial<Wallpaper>;
  const image = localImage(v.image) ? v.image : undefined;
  const source = wallpaperPresets.find(([id]) => id === v.source)?.[0]
    ?? (v.source === 'local' && image ? 'local' : 'night');
  return { enabled: v.enabled === true, source, image,
    ...(image && typeof v.localBrightness === 'number' && Number.isFinite(v.localBrightness) ? { localBrightness: Math.min(1, Math.max(0, v.localBrightness)) } : {}),
    tone: v.tone === 'graphite' ? 'graphite' : 'light',
    fit: wallpaperFits.find(([id]) => id === v.fit)?.[0] ?? 'cover',
    veil: percent(v.veil, 60, 0), edge: percent(v.edge, 100, 35) };
}
let cachedRaw: string | null | undefined;
let cachedWallpaper = wallpaperDefaults;
export function readWallpaper(): Wallpaper {
  try {
    const raw = localStorage.getItem(wallpaperKey);
    if (raw !== cachedRaw) {
      cachedWallpaper = normalizeWallpaper(JSON.parse(raw ?? 'null'));
      cachedRaw = raw;
    }
    return cachedWallpaper;
  } catch { return wallpaperDefaults; }
}
export function storeWallpaper(value: Wallpaper) {
  const next = normalizeWallpaper(value);
  const raw = JSON.stringify(next);
  localStorage.setItem(wallpaperKey, raw);
  cachedRaw = raw;
  return cachedWallpaper = next;
}

type WallpaperLight = Pick<Wallpaper, 'source' | 'localBrightness' | 'tone'>;
const imageBrightness = (value: WallpaperLight) => value.source === 'local'
  ? value.localBrightness ?? .32 : { night: .24, snow: .69, city: .27 }[value.source];

// A light UI preference must not lay white fog on inherently dark photographs.
export const wallpaperShade = (value: WallpaperLight) =>
  value.tone === 'light' && imageBrightness(value) >= .50 ? 'soft' : 'deep';

export function wallpaperForeground(value: WallpaperLight & Pick<Wallpaper, 'veil'>) {
  const strength = value.veil / 100;
  const tint = wallpaperShade(value) === 'soft' ? .88 : .09;
  return imageBrightness(value) * (1 - strength) + tint * strength >= .54 ? 'dark' : 'light';
}

export function wallpaperEffects(value: Pick<Wallpaper, 'veil' | 'edge'>): Record<string, string> {
  const scale = value.edge / 100;
  return {
    '--wall-veil': value.veil + '%',
    '--edge-alpha': String(Math.min(1, 1.24 * scale) * (1 - .45 * value.veil / 60)),
    '--edge-x': (3 + 10 * scale) + '%',
    '--edge-y': (4 + 21 * scale) + '%',
  };
}

export function wallpaperVariables(value: Wallpaper): Record<string, string> {
  const url = value.source === 'local' ? value.image : new URL('./wallpapers/' + value.source + '.webp', document.baseURI).href;
  return { '--wall-image': url ? 'url("' + url + '")' : 'none', ...wallpaperEffects(value) };
}

export async function prepareWallpaper(file: File): Promise<{ image: string; localBrightness: number }> {
  if (!acceptedTypes.includes(file.type) || file.size > 12 * 1024 * 1024)
    throw new Error('请选择 12 MB 以内的 JPG、PNG 或 WebP。');
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error('无法读取这张图片。'); }
  try {
    if (bitmap.width * bitmap.height > 40_000_000) throw new Error('图片尺寸过大，请缩小后重试。');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法处理这张图片。');
    canvas.width = canvas.height = 20;
    ctx.drawImage(bitmap, 0, 0, 20, 20);
    const pixels = ctx.getImageData(0, 0, 20, 20).data;
    const luminances = [];
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] > 210) luminances.push((.2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2]) / 255);
    }
    luminances.sort((a, b) => a - b);
    const localBrightness = luminances[Math.floor(luminances.length / 2)] ?? .32;
    for (const [limit, quality] of [[1920, .86], [1600, .82], [1280, .77], [960, .70]] as const) {
      const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL('image/webp', quality);
      if (localImage(image)) return { image, localBrightness };
    }
    throw new Error('图片无法保存，请换一张图片。');
  } finally { bitmap.close(); }
}
