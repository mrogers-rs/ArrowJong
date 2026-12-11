import { Rng } from '../core/rng';

/**
 * Background art, painted in code on a canvas so it needs no image files.
 * A night sky over a castle, a cold moon, and volleys of arrows falling through mist:
 * dark violet and bone white.
 */
export interface BackdropOptions {
  /** 'home' is the full scene; 'game' is darker and quieter so tiles stay easy to read. */
  mode: 'home' | 'game';
  seed?: number;
  /** Chapter theme; the later chapters each get their own scene. */
  theme?: string;
}

/** Sky colours (top, middle, horizon) for the chapters that have their own scene. */
const SKIES: Record<string, [string, string, string]> = {
  crypt: ['#07040d', '#120a1e', '#241634'],
  siege: ['#0d0310', '#2a0a26', '#6a1e3a'],
  bell: ['#070a1c', '#141a44', '#3a3478'],
  glass: ['#0b0418', '#1e0a3c', '#3c1a6e'],
  spire: ['#04061a', '#10124a', '#2c1f74'],
  throne: ['#0c0208', '#22061a', '#4a0e2c'],
};

const INK = '#0b0414';
const DEEP = '#170828';
const VIOLET = '#3a1766';
const BONE = '#f4eefc';

function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, angle: number, width: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // shaft
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(-len, 0);
  ctx.lineTo(0, 0);
  ctx.stroke();
  // barbed head
  const hl = width * 7;
  const hw = width * 3;
  ctx.beginPath();
  ctx.moveTo(hl, 0);
  ctx.lineTo(-hl * 0.15, -hw);
  ctx.lineTo(hl * 0.1, 0);
  ctx.lineTo(-hl * 0.15, hw);
  ctx.closePath();
  ctx.fill();
  // fletching
  const fx = -len;
  ctx.lineWidth = Math.max(1, width * 0.8);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(fx + k * width * 2.2, 0);
      ctx.lineTo(fx + k * width * 2.2 - width * 3, s * width * 3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function castle(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng, base: number): void {
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(0, h);
  let x = 0;
  const unit = Math.max(18, w / 34);
  while (x < w) {
    const tower = rng.next() < 0.28;
    const segW = unit * (tower ? 1.6 + rng.next() : 2 + rng.next() * 3);
    const top = tower ? base - unit * (3 + rng.next() * 4) : base - unit * (0.6 + rng.next() * 1.2);
    ctx.lineTo(x, top);
    if (tower && rng.next() < 0.6) {
      // spire
      ctx.lineTo(x + segW / 2, top - unit * (2 + rng.next() * 2.5));
      ctx.lineTo(x + segW, top);
    } else {
      // crenellations
      const merlons = Math.max(2, Math.round(segW / (unit * 0.7)));
      const mw = segW / (merlons * 2 - 1);
      for (let i = 0; i < merlons * 2 - 1; i++) {
        const mx = x + i * mw;
        if (i % 2 === 0) {
          ctx.lineTo(mx, top - unit * 0.45);
          ctx.lineTo(mx + mw, top - unit * 0.45);
        } else {
          ctx.lineTo(mx, top);
          ctx.lineTo(mx + mw, top);
        }
      }
    }
    ctx.lineTo(x + segW, top);
    x += segW;
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // a few slit windows, lit faintly
  ctx.fillStyle = 'rgba(190, 150, 255, 0.55)';
  for (let i = 0; i < Math.round(w / 90); i++) {
    const wx = rng.next() * w;
    const wy = base - unit * (0.5 + rng.next() * 3);
    ctx.fillRect(wx, wy, Math.max(2, unit * 0.12), unit * 0.5);
  }
}

export function paintBackdrop(canvas: HTMLCanvasElement, opts: BackdropOptions): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  if (!w || !h) return;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const rng = new Rng(opts.seed ?? 7);
  const game = opts.mode === 'game';

  const scene = opts.theme ? SCENES[opts.theme] : undefined;
  const colors = (opts.theme && SKIES[opts.theme]) || [INK, DEEP, VIOLET];

  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, colors[0]);
  sky.addColorStop(0.45, colors[1]);
  sky.addColorStop(1, colors[2]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  if (scene) {
    scene(ctx, w, h, rng, game);
    finish(ctx, w, h, game);
    return;
  }

  // Cold moon with a halo
  const mx = w * (game ? 0.82 : 0.2);
  const my = h * (game ? 0.12 : 0.1);
  const mr = Math.min(w, h) * (game ? 0.07 : 0.09);
  const halo = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 6);
  halo.addColorStop(0, 'rgba(230, 215, 255, 0.35)');
  halo.addColorStop(0.3, 'rgba(160, 110, 240, 0.14)');
  halo.addColorStop(1, 'rgba(60, 20, 110, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = BONE;
  ctx.globalAlpha = game ? 0.55 : 0.9;
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fill();
  // a bite of shadow makes it a waning, uneasy moon
  ctx.globalAlpha = 1;
  ctx.fillStyle = DEEP;
  ctx.beginPath();
  ctx.arc(mx + mr * 0.42, my - mr * 0.18, mr * 0.92, 0, Math.PI * 2);
  ctx.fill();

  // Thin stars
  for (let i = 0; i < (game ? 40 : 90); i++) {
    ctx.fillStyle = `rgba(240, 232, 255, ${0.15 + rng.next() * 0.5})`;
    const s = rng.next() * 1.4 + 0.3;
    ctx.fillRect(rng.next() * w, rng.next() * h * 0.6, s, s);
  }

  // Giant ghost arrowhead: the abstract centrepiece
  ctx.save();
  ctx.translate(w * 0.5, h * (game ? 0.5 : 0.42));
  ctx.rotate(-0.12);
  const g = Math.min(w, h) * (game ? 0.55 : 0.7);
  ctx.strokeStyle = `rgba(200, 170, 255, ${game ? 0.06 : 0.11})`;
  ctx.lineWidth = 2;
  for (let k = 0; k < 4; k++) {
    const s = g * (1 - k * 0.16);
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.62);
    ctx.lineTo(s * 0.38, s * 0.3);
    ctx.lineTo(0, s * 0.12);
    ctx.lineTo(-s * 0.38, s * 0.3);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();

  // Volleys of arrows falling at a slant
  const angle = Math.PI * 0.32 + (rng.next() - 0.5) * 0.08;
  const volleys = game ? 2 : 3;
  for (let v = 0; v < volleys; v++) {
    const depth = v / Math.max(1, volleys - 1); // 0 far, 1 near
    const count = Math.round((game ? 14 : 22) * (1.2 - depth * 0.5));
    const cx = rng.next() * w;
    const cy = rng.next() * h * 0.7;
    for (let i = 0; i < count; i++) {
      const x = cx + (rng.next() - 0.5) * w * 0.9;
      const y = cy + (rng.next() - 0.5) * h * 0.6;
      const width = 0.8 + depth * 1.8 + rng.next() * 0.6;
      const len = 30 + depth * 70 + rng.next() * 40;
      const a = (game ? 0.1 : 0.16) + depth * (game ? 0.12 : 0.3);
      ctx.strokeStyle = `rgba(244, 238, 252, ${a})`;
      ctx.fillStyle = `rgba(244, 238, 252, ${a * 1.2})`;
      // motion streak behind each arrow
      const streak = ctx.createLinearGradient(
        x - Math.cos(angle) * len * 3,
        y - Math.sin(angle) * len * 3,
        x,
        y,
      );
      streak.addColorStop(0, 'rgba(180, 140, 255, 0)');
      streak.addColorStop(1, `rgba(180, 140, 255, ${a * 0.5})`);
      ctx.save();
      ctx.strokeStyle = streak;
      ctx.lineWidth = width * 0.7;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(angle) * len * 3, y - Math.sin(angle) * len * 3);
      ctx.lineTo(x - Math.cos(angle) * len, y - Math.sin(angle) * len);
      ctx.stroke();
      ctx.restore();
      arrow(ctx, x, y, len, angle, width);
    }
  }

  // Castle on the horizon
  castle(ctx, w, h, rng, h * (game ? 0.93 : 0.86));

  // Arrows stuck in the ground in front of the walls
  ctx.strokeStyle = 'rgba(244, 238, 252, 0.35)';
  ctx.fillStyle = 'rgba(244, 238, 252, 0.35)';
  for (let i = 0; i < (game ? 6 : 14); i++) {
    const x = rng.next() * w;
    const y = h - rng.next() * h * 0.05;
    const tilt = Math.PI * 0.32 + (rng.next() - 0.5) * 0.4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-24 - rng.next() * 18, 0);
    ctx.lineTo(0, 0);
    ctx.stroke();
    ctx.restore();
  }

  finish(ctx, w, h, game);
}

/** Mist, vignette, and a quiet pool of light where the board or menu sits. */
function finish(ctx: CanvasRenderingContext2D, w: number, h: number, game: boolean): void {
  // Low mist
  for (let i = 0; i < 4; i++) {
    const y = h * (0.78 + i * 0.06);
    const mist = ctx.createLinearGradient(0, y - 40, 0, y + 40);
    mist.addColorStop(0, 'rgba(170, 130, 240, 0)');
    mist.addColorStop(0.5, `rgba(170, 130, 240, ${game ? 0.06 : 0.1})`);
    mist.addColorStop(1, 'rgba(170, 130, 240, 0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, y - 40, w, 80);
  }

  // Vignette
  const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(5, 0, 12, ${game ? 0.65 : 0.5})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // A pool of shadow behind the menu keeps its text crisp over the arrows
  if (!game) {
    const pool = ctx.createRadialGradient(w / 2, h * 0.5, 0, w / 2, h * 0.5, Math.min(w, 520) * 0.75);
    pool.addColorStop(0, 'rgba(8, 2, 18, 0.6)');
    pool.addColorStop(1, 'rgba(8, 2, 18, 0)');
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, w, h);
  }

  // Faint glow where the board sits, so tiles read cleanly
  if (game) {
    const pool = ctx.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.max(w, h) * 0.5);
    pool.addColorStop(0, 'rgba(138, 92, 214, 0.12)');
    pool.addColorStop(1, 'rgba(138, 92, 214, 0)');
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, w, h);
  }
}

type Scene = (ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng, game: boolean) => void;

function stars(ctx: CanvasRenderingContext2D, w: number, h: number, rng: Rng, n: number, top = 0.6): void {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(240, 232, 255, ${0.15 + rng.next() * 0.5})`;
    const s = rng.next() * 1.4 + 0.3;
    ctx.fillRect(rng.next() * w, rng.next() * h * top, s, s);
  }
}

function moon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number, tint = '230, 215, 255'): void {
  const halo = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 6);
  halo.addColorStop(0, `rgba(${tint}, 0.3)`);
  halo.addColorStop(1, 'rgba(60, 20, 110, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - r * 6, y - r * 6, r * 12, r * 12);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = BONE;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** A pointed gothic arch outline, from its base centre. */
function archPath(ctx: CanvasRenderingContext2D, cx: number, base: number, half: number, rise: number): void {
  ctx.moveTo(cx - half, base);
  ctx.lineTo(cx - half, base - rise);
  ctx.quadraticCurveTo(cx - half, base - rise - half * 1.3, cx, base - rise - half * 1.7);
  ctx.quadraticCurveTo(cx + half, base - rise - half * 1.3, cx + half, base - rise);
  ctx.lineTo(cx + half, base);
}

function flame(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, alpha: number): void {
  const g = ctx.createRadialGradient(x, y - s, 0, x, y - s, s * 5);
  g.addColorStop(0, `rgba(255, 170, 90, ${alpha * 0.45})`);
  g.addColorStop(1, 'rgba(255, 120, 60, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - s * 5, y - s * 6, s * 10, s * 10);
  ctx.fillStyle = `rgba(255, 210, 150, ${alpha})`;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 2.4);
  ctx.quadraticCurveTo(x + s, y - s * 0.8, x, y);
  ctx.quadraticCurveTo(x - s, y - s * 0.8, x, y - s * 2.4);
  ctx.fill();
}

const SCENES: Record<string, Scene> = {
  /** Vaulted crypt: rows of arches fading into the dark, candles along the floor. */
  crypt(ctx, w, h, rng, game) {
    for (let row = 0; row < 3; row++) {
      const depth = row / 2;
      const half = (w / 9) * (0.6 + depth * 0.6);
      const base = h * (0.62 + depth * 0.3);
      ctx.strokeStyle = `rgba(200, 175, 240, ${(game ? 0.06 : 0.1) + depth * 0.1})`;
      ctx.lineWidth = 2 + depth * 4;
      for (let cx = -half + (row % 2) * half; cx < w + half * 2; cx += half * 2.4) {
        ctx.beginPath();
        archPath(ctx, cx, base, half, h * 0.12);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(5, 2, 10, 0.85)';
    ctx.fillRect(0, h * 0.92, w, h * 0.08);
    for (let i = 0; i < (game ? 8 : 14); i++) {
      const x = rng.next() * w;
      const y = h * (0.9 + rng.next() * 0.05);
      ctx.fillStyle = 'rgba(244, 238, 252, 0.5)';
      ctx.fillRect(x - 2.5, y, 5, 14 + rng.next() * 10);
      flame(ctx, x, y, 3 + rng.next() * 2, game ? 0.6 : 0.9);
    }
  },
  /** A castle under siege: walls in flames, burning arrows arcing overhead, embers rising. */
  siege(ctx, w, h, rng, game) {
    stars(ctx, w, h, rng, game ? 20 : 40, 0.4);
    const glow = ctx.createLinearGradient(0, h * 0.55, 0, h);
    glow.addColorStop(0, 'rgba(255, 110, 60, 0)');
    glow.addColorStop(1, `rgba(255, 110, 60, ${game ? 0.18 : 0.3})`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, h * 0.55, w, h * 0.45);
    castle(ctx, w, h, rng, h * (game ? 0.92 : 0.86));
    for (let i = 0; i < 7; i++) flame(ctx, rng.next() * w, h * (0.86 + rng.next() * 0.06), 6 + rng.next() * 6, 0.8);
    for (let i = 0; i < (game ? 10 : 18); i++) {
      const x = rng.next() * w;
      const y = rng.next() * h * 0.7;
      const a = -Math.PI * 0.12 + (rng.next() - 0.5) * 0.3;
      ctx.strokeStyle = 'rgba(255, 220, 190, 0.35)';
      ctx.fillStyle = 'rgba(255, 220, 190, 0.45)';
      arrow(ctx, x, y, 40 + rng.next() * 40, a, 1.2 + rng.next());
      flame(ctx, x + Math.cos(a) * 6, y + Math.sin(a) * 6, 2.5, 0.8);
    }
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(255, ${150 + rng.next() * 80}, 90, ${0.2 + rng.next() * 0.5})`;
      ctx.fillRect(rng.next() * w, h * (0.3 + rng.next() * 0.6), 2, 2);
    }
  },
  /** A bell tower against drifting cloud, a weathervane on its spire. */
  bell(ctx, w, h, rng, game) {
    stars(ctx, w, h, rng, game ? 40 : 80);
    moon(ctx, w * 0.78, h * 0.14, Math.min(w, h) * 0.06, game ? 0.5 : 0.85);
    for (let i = 0; i < 5; i++) {
      const y = h * (0.2 + i * 0.13);
      ctx.fillStyle = `rgba(150, 140, 230, ${game ? 0.04 : 0.07})`;
      ctx.beginPath();
      ctx.ellipse(rng.next() * w, y, w * 0.5, 18 + rng.next() * 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const tw = Math.min(w * 0.22, 160);
    const tx = w * (game ? 0.14 : 0.5) - tw / 2;
    const top = h * 0.3;
    ctx.fillStyle = INK;
    ctx.fillRect(tx, top, tw, h - top);
    ctx.beginPath();
    ctx.moveTo(tx - 8, top);
    ctx.lineTo(tx + tw / 2, top - tw * 1.1);
    ctx.lineTo(tx + tw + 8, top);
    ctx.fill();
    // belfry arch with the bell
    ctx.fillStyle = 'rgba(190, 160, 255, 0.25)';
    ctx.beginPath();
    archPath(ctx, tx + tw / 2, top + tw * 0.9, tw * 0.28, tw * 0.25);
    ctx.fill();
    ctx.fillStyle = 'rgba(244, 238, 252, 0.55)';
    ctx.beginPath();
    const bx = tx + tw / 2;
    const by = top + tw * 0.45;
    ctx.moveTo(bx - tw * 0.16, by + tw * 0.3);
    ctx.quadraticCurveTo(bx - tw * 0.13, by, bx, by - tw * 0.02);
    ctx.quadraticCurveTo(bx + tw * 0.13, by, bx + tw * 0.16, by + tw * 0.3);
    ctx.fill();
    // weathervane
    const vy = top - tw * 1.1;
    ctx.strokeStyle = 'rgba(244, 238, 252, 0.6)';
    ctx.fillStyle = 'rgba(244, 238, 252, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx, vy);
    ctx.lineTo(bx, vy - 30);
    ctx.stroke();
    arrow(ctx, bx + 16, vy - 24, 30, 0, 1.6);
    castle(ctx, w, h, rng, h * 0.95);
  },
  /** A cathedral rose window throwing coloured light, between tall pillars. */
  glass(ctx, w, h, rng, game) {
    const cx = w / 2;
    const cy = h * (game ? 0.3 : 0.32);
    const r = Math.min(w, h) * (game ? 0.32 : 0.36);
    const hues = ['192, 139, 255', '95, 224, 208', '255, 140, 198', '244, 238, 252'];
    const petals = 12;
    for (let i = 0; i < petals; i++) {
      const a0 = (i / petals) * Math.PI * 2;
      const a1 = ((i + 1) / petals) * Math.PI * 2;
      ctx.fillStyle = `rgba(${hues[i % hues.length]}, ${game ? 0.07 : 0.12})`;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0 + 0.03, a1 - 0.03);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = `rgba(244, 238, 252, ${game ? 0.12 : 0.22})`;
    ctx.lineWidth = 3;
    for (const k of [1, 0.66, 0.33]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * k, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.33, cy + Math.sin(a) * r * 0.33);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
    // light shafts
    for (let i = 0; i < 4; i++) {
      const sx = cx + (rng.next() - 0.5) * r;
      const g = ctx.createLinearGradient(sx, cy, sx, h);
      g.addColorStop(0, `rgba(${hues[i]}, ${game ? 0.05 : 0.09})`);
      g.addColorStop(1, `rgba(${hues[i]}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sx - 20, cy);
      ctx.lineTo(sx + 20, cy);
      ctx.lineTo(sx + 120, h);
      ctx.lineTo(sx - 40, h);
      ctx.fill();
    }
    ctx.fillStyle = INK;
    const pw = Math.max(26, w * 0.05);
    for (const px of [w * 0.06, w * 0.94 - pw]) ctx.fillRect(px, 0, pw, h);
  },
  /** A sorcerer's spire under swirling stars, rune circles turning in the air. */
  spire(ctx, w, h, rng, game) {
    const cx = w * 0.5;
    const cy = h * 0.32;
    for (let i = 0; i < (game ? 140 : 240); i++) {
      const t = rng.next() * 6 * Math.PI;
      const rr = (t / (6 * Math.PI)) * Math.max(w, h) * 0.7;
      ctx.fillStyle = `rgba(220, 210, 255, ${0.1 + rng.next() * 0.45})`;
      const s = rng.next() * 1.6 + 0.4;
      ctx.fillRect(cx + Math.cos(t) * rr + (rng.next() - 0.5) * 30, cy + Math.sin(t) * rr * 0.6 + (rng.next() - 0.5) * 30, s, s);
    }
    const rings: [number, number, number, string][] = [
      [w * 0.2, h * 0.22, 60, '192, 139, 255'],
      [w * 0.82, h * 0.4, 46, '95, 224, 208'],
      [w * 0.62, h * 0.12, 34, '255, 140, 198'],
    ];
    for (const [x, y, r, c] of rings) {
      ctx.strokeStyle = `rgba(${c}, ${game ? 0.14 : 0.25})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r * 0.76, y + Math.sin(a) * r * 0.76);
        ctx.lineTo(x + Math.cos(a) * r * 0.96, y + Math.sin(a) * r * 0.96);
        ctx.stroke();
      }
    }
    ctx.fillStyle = INK;
    const sw = Math.min(w * 0.14, 110);
    const sx = game ? w * 0.86 : w * 0.5;
    ctx.beginPath();
    ctx.moveTo(sx - sw / 2, h);
    ctx.lineTo(sx - sw * 0.3, h * 0.5);
    ctx.lineTo(sx - sw * 0.42, h * 0.48);
    ctx.lineTo(sx, h * 0.18);
    ctx.lineTo(sx + sw * 0.42, h * 0.48);
    ctx.lineTo(sx + sw * 0.3, h * 0.5);
    ctx.lineTo(sx + sw / 2, h);
    ctx.fill();
    ctx.fillStyle = 'rgba(192, 139, 255, 0.7)';
    ctx.beginPath();
    ctx.arc(sx, h * 0.2, 5, 0, Math.PI * 2);
    ctx.fill();
    castle(ctx, w, h, rng, h * 0.96);
  },
  /** The throne room: hanging banners, a high throne, thorns creeping along the floor. */
  throne(ctx, w, h, rng, game) {
    const n = Math.max(4, Math.round(w / 180));
    for (let i = 0; i < n; i++) {
      const bw = Math.min(70, w / (n * 2.2));
      const x = ((i + 0.5) / n) * w - bw / 2;
      const bh = h * (0.34 + rng.next() * 0.1);
      ctx.fillStyle = `rgba(120, 20, 60, ${game ? 0.35 : 0.55})`;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + bw, 0);
      ctx.lineTo(x + bw, bh);
      ctx.lineTo(x + bw / 2, bh - bw * 0.4);
      ctx.lineTo(x, bh);
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 238, 252, 0.3)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + bw / 2, bh * 0.25);
      ctx.lineTo(x + bw / 2, bh * 0.6);
      ctx.moveTo(x + bw * 0.3, bh * 0.4);
      ctx.lineTo(x + bw * 0.7, bh * 0.4);
      ctx.stroke();
    }
    if (!game) {
      const tx = w / 2;
      const ty = h * 0.88;
      const tw = Math.min(w * 0.3, 220);
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.moveTo(tx - tw / 2, ty);
      ctx.lineTo(tx - tw / 2, ty - tw * 0.5);
      ctx.lineTo(tx - tw * 0.3, ty - tw * 1.5);
      ctx.lineTo(tx - tw * 0.15, ty - tw * 1.2);
      ctx.lineTo(tx, ty - tw * 1.7);
      ctx.lineTo(tx + tw * 0.15, ty - tw * 1.2);
      ctx.lineTo(tx + tw * 0.3, ty - tw * 1.5);
      ctx.lineTo(tx + tw / 2, ty - tw * 0.5);
      ctx.lineTo(tx + tw / 2, ty);
      ctx.fill();
    }
    // thorns
    ctx.strokeStyle = 'rgba(30, 6, 20, 0.95)';
    ctx.fillStyle = 'rgba(30, 6, 20, 0.95)';
    ctx.lineWidth = 4;
    for (let v = 0; v < 2; v++) {
      const base = h * (0.94 + v * 0.03);
      ctx.beginPath();
      ctx.moveTo(0, base);
      for (let x = 0; x <= w; x += 40) ctx.quadraticCurveTo(x + 20, base - 18 + rng.next() * 36, x + 40, base);
      ctx.stroke();
      for (let x = 10; x < w; x += 22 + rng.next() * 20) {
        const y = base + (rng.next() - 0.5) * 14;
        const up = rng.next() < 0.5 ? -1 : 1;
        ctx.beginPath();
        ctx.moveTo(x - 4, y);
        ctx.lineTo(x, y + up * 12);
        ctx.lineTo(x + 4, y);
        ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(0, h * 0.97, w, h * 0.03);
  },
};

/** Add a backdrop canvas to a screen element and keep it sized to the window. */
export function attachBackdrop(screen: HTMLElement, opts: BackdropOptions): () => void {
  const canvas = document.createElement('canvas');
  canvas.className = 'backdrop';
  canvas.setAttribute('aria-hidden', 'true');
  screen.prepend(canvas);
  let raf = 0;
  const paint = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => paintBackdrop(canvas, opts));
  };
  paint();
  window.addEventListener('resize', paint);
  return () => window.removeEventListener('resize', paint);
}
