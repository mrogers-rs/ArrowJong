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
}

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

  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, INK);
  sky.addColorStop(0.45, DEEP);
  sky.addColorStop(1, VIOLET);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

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
