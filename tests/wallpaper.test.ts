import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeWallpaper, wallpaperDefaults, wallpaperForeground, wallpaperShade } from '../src/wallpaper';

test('old or missing data preserves official themes and has reversible defaults', () => {
  assert.deepEqual(normalizeWallpaper(null), wallpaperDefaults);
  const value = normalizeWallpaper({ enabled: 'true', tone: 'warm', source: 'bad', fit: 'stretch', veil: 1000, edge: -5 });
  assert.deepEqual(value, { ...wallpaperDefaults, image: undefined, veil: 60, edge: 0 });
});

test('only recognized local image encodings can reenter the wallpaper CSS', () => {
  for (const image of ['https://example.com/custom.webp', 'data:image/svg+xml;base64,Zg==', 'data:image/webp;base64,abc")', 'data:image/webp;base64,' + 'a'.repeat(800_000)]) {
    assert.equal(normalizeWallpaper({ source: 'local', image }).source, 'night');
  }
  const image = 'data:image/webp;base64,Zg==';
  assert.equal(normalizeWallpaper({ source: 'local', image }).image, image);
});

test('wallpaper contrast follows picture luminance and scrim, not just the chrome theme', () => {
  assert.equal(wallpaperForeground(wallpaperDefaults), 'light');
  assert.equal(wallpaperForeground({ ...wallpaperDefaults, source:'snow' }), 'dark');
  assert.equal(wallpaperForeground({ ...wallpaperDefaults, veil:60 }), 'light');
  assert.equal(wallpaperForeground({ ...wallpaperDefaults, source:'snow', tone:'graphite', veil:60 }), 'light');
  assert.equal(wallpaperForeground({ ...wallpaperDefaults, source:'local', localBrightness:.72 }), 'dark');
});

test('night and street backgrounds use a dark scrim even when the interface preference is light', () => {
  for (const source of ['night', 'city'] as const) {
    assert.equal(wallpaperShade({ ...wallpaperDefaults, source }), 'deep');
    assert.equal(wallpaperForeground({ ...wallpaperDefaults, source, veil:20 }), 'light');
  }
  assert.equal(wallpaperShade({ ...wallpaperDefaults, source:'snow' }), 'soft');
  assert.equal(wallpaperShade({ ...wallpaperDefaults, source:'snow', tone:'graphite' }), 'deep');
});
