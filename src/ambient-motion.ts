import type { Palette } from './theme';

const W = 1280, H = 800, TAU = 2 * Math.PI;
type RGB = readonly [number, number, number];
type Point = { x: number; y: number; z: number; phase: number; drift: number; radius: number };
const white: RGB = [255, 255, 255];
const styles: Record<Palette, { hue: RGB; dust: RGB; seed: number; strength: number }> = {
  graphite: { hue: [153, 179, 217], dust: [211, 227, 255], seed: 91, strength: 1 },
  ice: { hue: [157, 181, 201], dust: [203, 226, 241], seed: 53, strength: .64 },
  warm: { hue: [205, 181, 157], dust: [239, 218, 194], seed: 231, strength: .55 },
  light: { hue: [126, 163, 187], dust: [109, 149, 176], seed: 111, strength: .90 },
};
const rgba = (rgb: RGB, opacity: number) => `rgba(${rgb.join(',')},${Math.min(1, Math.max(0, opacity))})`;
const smooth = (a: number, b: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

function dust(seed: number): Point[] {
  const next = () => ((seed = Math.imul(1664525, seed) + 1013904223 | 0) >>> 0) / 4294967296;
  return Array.from({ length: 112 }, () => ({ x: next(), y: next(), z: next(), phase: next() * TAU, drift: next(), radius: next() }));
}

export function createAmbientPaint(ctx: CanvasRenderingContext2D, palette: Palette) {
  const { hue, dust: tint, seed, strength } = styles[palette];
  const light = palette === 'light', ice = palette === 'ice', warm = palette === 'warm';
  const points = dust(seed);
  const blob = (x: number, y: number, rx: number, ry: number, angle: number, color: RGB, a: number) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, rgba(color, a)); g.addColorStop(.35, rgba(color, a * .60));
    g.addColorStop(.7, rgba(color, a * .18)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2); ctx.restore();
  };
  return (t: number, intro: number | null) => {
    ctx.clearRect(0, 0, W, H);
    const launch = intro === null ? 0 : smooth(0, .63, intro) * (1 - smooth(.82, 1.44, intro));
    const horizontal = W * (.46 + .051 * Math.sin(t * .56));
    const y = H * ((ice ? .72 : warm ? .79 : .78) + .026 * Math.sin(t * .62 + .35));
    const angle = ice ? -.32 : warm ? -.10 : -.035;
    const idle = .85 + .15 * Math.sin(t * .56 + .65);
    if (light) {
      // Keep silver light local to the floor, with no tint or mask near the edges.
      blob(horizontal, y - 28, W * .46, H * .19, angle, hue, .14 * launch + .075 * idle);
      blob(horizontal, y + 15, W * .47, H * .10, angle, white, .74 * launch + .23 * idle);
      blob(horizontal - 12, y + 22, W * .32, H * .051, angle, white, .58 * launch + .12 * idle);
    } else {
      blob(horizontal, y - 10, W * .53, H * (ice ? .145 : .103), angle, hue, strength * (.33 * launch + .132 * idle));
      blob(horizontal - 46, y + 3, W * .38, H * .061, angle, tint, strength * (.21 * launch + .106 * idle));
    }
    for (let index = 0; index < points.length; index++) {
      const p = points[index];
      const rate = 5 + p.z * 18;
      const unwrapped = p.x * (W + 160) + (index % 4 === 0 ? -1 : 1) * rate * t;
      const x = ((unwrapped % (W + 160)) + W + 160) % (W + 160) - 80;
      const vx = x / W - .5;
      const center = y + (ice ? -.32 : warm ? -.09 : -.018) * (x - horizontal);
      const travel = (p.y + t * (warm ? -.012 : -.005) + 1e3) % 1;
      const vertical = (travel - .5) * (105 + 200 * p.drift);
      const cy = center + vertical + Math.sin(t * .69 + p.phase) * (7 + p.z * 10);
      const field = (1 - smooth(.31, .52, Math.abs(vx))) * (1 - smooth(.38, .50, Math.abs(travel - .5)));
      const shimmer = .48 + .52 * (.5 + .5 * Math.sin(t * (.9 + p.drift * .88) + p.phase));
      const a = field * shimmer * strength * (.62 + .38 * p.z) * (1 + .55 * launch);
      if (a < .02) continue;
      const diameter = .58 + p.radius * 1.47;
      const silver = light && index % 3 !== 0;
      const bright = silver ? white : tint;
      if (index % 17 === 0) blob(x, cy, diameter * 3.1, diameter * 2.9, 0, bright, .39 * a);
      ctx.fillStyle = rgba(bright, a * (light && !silver ? .33 : .74));
      ctx.beginPath(); ctx.ellipse(x, cy, diameter, diameter * .72, angle, 0, TAU); ctx.fill();
    }
  };
}
