import { applyMove, createState } from '../core/board';
import { findHint } from '../core/hint';
import { DX, DY, type GameState, type LevelDef, type MoveResult, type PathPoint, type TileState } from '../core/types';
import { sfx } from './audio';
import { h, icon, wait } from './dom';
import { DIR_NAMES, faceName, fogSvg, mirrorSvg, portalSvg, tileSvg } from './tileArt';

export interface GameOptions {
  level: LevelDef;
  title: string;
  subtitle: string;
  theme: string;
  onExit: () => void;
  onWin: (result: { stars: number; moves: number; helps: number }) => void;
  onLose: () => void;
}

/** Draw a tile's face, arrow and badges; cheap to call again after every move. */
export function paintTile(el: HTMLElement, t: TileState, mini = false): void {
  const key = `${t.kind}.${t.dir}.${t.fog ? 1 : 0}.${t.fuse ?? ''}.${t.spin ? 1 : 0}.${t.gold ? 1 : 0}.${t.iron ? 1 : 0}`;
  const cls = ['tile'];
  if (mini) cls.push('mini');
  if (!mini && t.locked) cls.push('locked');
  if (!mini && t.iron) cls.push('iron');
  if (t.fog) cls.push('fog');
  if (t.gold) cls.push('gold');
  if (t.spin) cls.push('spin');
  if (t.fuse !== null) cls.push('burning');
  if (t.fuse !== null && t.fuse <= 2) cls.push('hot');
  for (const c of ['moving', 'hinted', 'guide', 'drop', 'unlocking', 'bump', 'shake', 'nudge', 'turned']) if (el.classList.contains(c)) cls.push(c);
  el.className = cls.join(' ');
  if (el.dataset.key === key) return;
  const turned = el.dataset.key && t.spin && el.dataset.dir !== String(t.dir);
  el.dataset.key = key;
  el.dataset.dir = String(t.dir);
  const face = t.fog ? fogSvg(t.dir) : tileSvg(t.kind, t.dir);
  let badges = '';
  if (t.spin) badges += `<div class="vane" aria-hidden="true">${icon('vane')}</div>`;
  if (t.fuse !== null) badges += `<div class="fuse" aria-hidden="true">${icon('flame')}<b>${Math.max(0, t.fuse)}</b></div>`;
  el.innerHTML = `<div class="body">${face}</div>${mini ? '' : `<div class="chain">${icon('lock')}${t.iron ? '<i>2</i>' : ''}</div>`}${badges}`;
  const bits = [t.fog ? 'Shrouded tile' : faceName(t.kind), `arrow ${DIR_NAMES[t.dir]}`];
  if (t.locked) bits.push(t.iron ? 'iron lock' : 'locked');
  if (t.spin) bits.push('weathervane');
  if (t.fuse !== null) bits.push(`fuse ${t.fuse}`);
  if (t.gold) bits.push('gilded');
  el.setAttribute('aria-label', bits.join(', '));
  if (turned) {
    el.classList.remove('turned');
    void el.offsetWidth;
    el.classList.add('turned');
  }
}

const ASPECT = 1.24; // cell height / width

export class Game {
  readonly el: HTMLElement;
  private state: GameState;
  private history: GameState[] = [];
  private tileEls = new Map<number, HTMLElement>();
  private board!: HTMLElement;
  private trayEl!: HTMLElement;
  private tipEl!: HTMLElement;
  private hudEl!: HTMLElement;
  private stage!: HTMLElement;
  private cw = 60;
  private ch = 74;
  private busy = false;
  private helps = 0;
  private combo = 0;
  private tutorialStep = 0;
  private hinted: number | null = null;
  private resizeHandler = () => this.layout();
  private ended = false;

  constructor(private opts: GameOptions) {
    this.state = createState(opts.level);
    this.el = this.build();
    window.addEventListener('resize', this.resizeHandler);
    window.visualViewport?.addEventListener('resize', this.resizeHandler);
  }

  destroy(): void {
    window.removeEventListener('resize', this.resizeHandler);
    window.visualViewport?.removeEventListener('resize', this.resizeHandler);
  }

  private get level(): LevelDef {
    return this.opts.level;
  }

  private build(): HTMLElement {
    const back = h('button', { class: 'icon-btn', 'aria-label': 'Back', html: icon('back') });
    back.addEventListener('click', () => this.opts.onExit());
    const undo = h('button', { class: 'icon-btn', 'aria-label': 'Undo', html: icon('undo') });
    undo.addEventListener('click', () => this.undo());
    const hint = h('button', { class: 'icon-btn', 'aria-label': 'Hint', html: icon('hint') });
    hint.addEventListener('click', () => this.hint());
    const restart = h('button', { class: 'icon-btn', 'aria-label': 'Restart', html: icon('restart') });
    restart.addEventListener('click', () => this.restart());

    const top = h(
      'header',
      { class: 'topbar' },
      back,
      h('div', { class: 'titles' }, h('div', { class: 'lvl' }, this.opts.title), h('div', { class: 'chap' }, this.opts.subtitle)),
      h('div', { class: 'actions' }, undo, hint, restart),
    );

    this.board = h('div', { class: 'board', role: 'grid', 'aria-label': 'Game board' });
    this.hudEl = h('div', { class: 'hud', 'aria-live': 'polite' });
    this.stage = h('div', { class: 'stage' }, this.board);
    const hasTip = !!(this.level.tip || this.level.tutorial?.length);
    this.tipEl = h('div', { class: `tip${hasTip ? '' : ' none'}`, 'aria-live': 'polite' });
    this.trayEl = h('div', { class: 'tray-slots' });
    const tray = h('div', { class: 'tray' }, h('div', { class: 'tray-label' }, 'Tray'), this.trayEl);

    const side = h('div', { class: 'side' }, this.tipEl, this.hudEl, tray);
    const root = h('div', { class: `screen game theme-${this.opts.theme}` }, top, this.stage, side);
    root.addEventListener('pointerdown', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('.board .tile');
      if (!t) return;
      e.preventDefault();
      void this.tap(Number(t.dataset.id));
    });

    this.renderBoard();
    this.updateTip();
    requestAnimationFrame(() => this.layout());
    return root;
  }

  /** Fit the board to the screen. */
  layout(): void {
    const vw = window.visualViewport?.width ?? window.innerWidth;
    const { width: w, height: hh, trayCap } = this.level;
    // Tray tiles have a fixed size so the board can take whatever room is left.
    const landscapePhone = vw > (window.visualViewport?.height ?? window.innerHeight) && (window.visualViewport?.height ?? window.innerHeight) <= 560;
    const tw = Math.floor(landscapePhone ? 44 : Math.min(vw >= 700 ? 62 : 50, (vw - 60) / trayCap - 6));
    this.el.style.setProperty('--tw', `${tw}px`);
    const ring = 22; // felt border + gold ring around the board
    const availW = Math.min(this.stage.clientWidth || vw, 980) - ring * 2;
    const availH = (this.stage.clientHeight || 400) - ring * 2;
    let cw = Math.min(availW / w, availH / (hh * ASPECT), 96);
    cw = Math.max(18, Math.floor(cw));
    this.cw = cw;
    this.ch = Math.round(cw * ASPECT);
    this.el.style.setProperty('--cw', `${this.cw}px`);
    this.el.style.setProperty('--ch', `${this.ch}px`);
    this.board.style.width = `${w * this.cw}px`;
    this.board.style.height = `${hh * this.ch}px`;
    for (const [id, el] of this.tileEls) {
      const t = this.state.tiles[id];
      if (t.where === 'board') this.place(el, t.x, t.y, 0);
    }
  }

  private place(el: HTMLElement, x: number, y: number, ms: number): void {
    el.style.transitionDuration = `${ms}ms`;
    el.style.transform = `translate3d(${x * this.cw}px, ${y * this.ch}px, 0)`;
  }

  private renderBoard(): void {
    const { width: w, height: hh } = this.level;
    this.board.innerHTML = '';
    this.tileEls.clear();
    const slots = h('div', { class: 'slots' });
    slots.style.gridTemplateColumns = `repeat(${w}, 1fr)`;
    slots.style.gridTemplateRows = `repeat(${hh}, 1fr)`;
    for (let i = 0; i < w * hh; i++) slots.append(h('div', { class: 'slot' }));
    this.board.append(slots);
    const pin = (el: HTMLElement, x: number, y: number) => {
      el.style.left = `calc(${x} * var(--cw))`;
      el.style.top = `calc(${y} * var(--ch))`;
      this.board.append(el);
    };
    for (const s of this.level.stones) pin(h('div', { class: 'stone', 'aria-label': 'Stone' }), s.x, s.y);
    for (const m of this.level.mirrors ?? []) {
      pin(h('div', { class: 'floor mirror', 'aria-label': `Mirror ${m.slash === '/' ? 'rising' : 'falling'}`, html: mirrorSvg(m.slash) }), m.x, m.y);
    }
    (this.level.portals ?? []).forEach(([a, b], i) => {
      for (const c of [a, b]) pin(h('div', { class: `floor portal p${i}`, 'aria-label': `Portal ${i + 1}`, html: portalSvg(i) }), c.x, c.y);
    });
    for (const t of this.state.tiles) {
      if (t.where !== 'board') continue;
      const el = h('div', { 'data-id': t.id, role: 'button' });
      this.paintTile(el, t);
      this.place(el, t.x, t.y, 0);
      this.board.append(el);
      this.tileEls.set(t.id, el);
    }
    this.renderTray();
    this.renderHud();
    this.markGuide();
  }

  private paintTile(el: HTMLElement, t: TileState, mini = false): void {
    paintTile(el, t, mini);
  }

  /** Bring every tile on the board in line with the state: arrows, shrouds, locks, fuses. */
  private syncTiles(): void {
    for (const [id, el] of this.tileEls) {
      const t = this.state.tiles[id];
      if (t.where === 'board') this.paintTile(el, t);
    }
    this.renderHud();
  }

  private renderHud(): void {
    const s = this.state;
    const parts: string[] = [];
    if (s.moveLimit) {
      const left = Math.max(0, s.moveLimit - s.moves);
      parts.push(`<span class="chip${left <= 3 ? ' warn' : ''}">${icon('clock', 'tiny')} ${left} move${left === 1 ? '' : 's'} left</span>`);
    }
    if (s.goal === 'gold') {
      const gold = s.tiles.filter((t) => t.gold);
      const done = gold.filter((t) => t.where === 'gone').length;
      parts.push(`<span class="chip gold">${icon('crown', 'tiny')} Gilded ${done} of ${gold.length}</span>`);
    }
    this.hudEl.innerHTML = parts.join('');
    this.hudEl.classList.toggle('show', parts.length > 0);
  }

  private renderTray(popIds: number[] = []): void {
    this.trayEl.innerHTML = '';
    for (let i = 0; i < this.state.trayCap; i++) {
      const id = this.state.tray[i];
      const slot = h('div', { class: 'tray-slot' });
      if (id !== undefined) {
        const t = this.state.tiles[id];
        const el = h('div', { class: popIds.includes(id) ? 'drop' : '' });
        this.paintTile(el, { ...t, fog: false, spin: false }, true);
        slot.append(el);
      }
      this.trayEl.append(slot);
    }
    const danger = this.state.tray.length >= this.state.trayCap - 1 && this.state.trayCap > 1;
    this.trayEl.parentElement?.classList.toggle('danger', danger);
  }

  private markGuide(): void {
    this.board.querySelectorAll('.guide').forEach((e) => e.classList.remove('guide'));
    this.board.querySelector('.hand')?.remove();
    const step = this.level.tutorial?.[this.tutorialStep];
    if (step?.tap === undefined) return;
    const el = this.tileEls.get(step.tap);
    if (!el) return;
    el.classList.add('guide');
    const hand = h('div', { class: 'hand', html: '👆' });
    el.append(hand);
  }

  private updateTip(): void {
    const steps = this.level.tutorial;
    let text = '';
    if (steps && this.tutorialStep < steps.length) text = steps[this.tutorialStep].text;
    else text = this.level.tip ?? '';
    this.tipEl.textContent = text;
    this.tipEl.classList.toggle('show', !!text);
  }

  private async tap(id: number): Promise<void> {
    if (this.busy || this.ended || this.state.status !== 'playing') return;
    const step = this.level.tutorial?.[this.tutorialStep];
    if (step?.tap !== undefined && step.tap !== id) {
      const g = this.tileEls.get(step.tap);
      g?.classList.remove('nudge');
      void g?.offsetWidth;
      g?.classList.add('nudge');
      return;
    }
    const prev = this.state;
    const { state, result } = applyMove(prev, id);
    if (result.type === 'invalid') {
      this.shake(id, result.reason === 'locked');
      return;
    }
    this.busy = true;
    this.clearHint();
    this.dismissToast();
    this.history.push(prev);
    this.state = state;
    sfx.tap();
    try {
      await this.animate(result);
    } finally {
      this.busy = false;
    }
    if (step) {
      this.tutorialStep++;
      this.markGuide();
      this.updateTip();
    }
    this.afterMove();
  }

  private shake(id: number, locked: boolean): void {
    const el = this.tileEls.get(id);
    if (!el) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
    sfx.denied();
    if (locked) this.flashTip('That tile is locked. Clear a tile next to it to free it.');
  }

  private toastTimer = 0;

  /** A short message that floats above the tray without moving the board. */
  private flashTip(text: string, action?: { label: string; run: () => void }): void {
    this.dismissToast();
    const t = h('div', { class: `toast${action ? ' has-action' : ''}`, role: 'status' }, h('span', {}, text));
    if (action) {
      const btn = h('button', { class: 'btn primary toast-btn' }, action.label);
      btn.addEventListener('click', () => {
        this.dismissToast();
        action.run();
      });
      t.append(btn);
    }
    this.el.append(t);
    // A toast with a button stays up long enough to read it and reach for the button.
    this.toastTimer = window.setTimeout(() => t.remove(), action ? 9000 : 2800);
  }

  private dismissToast(): void {
    window.clearTimeout(this.toastTimer);
    this.el.querySelector('.toast')?.remove();
  }

  private dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

  private async animate(r: MoveResult): Promise<void> {
    if (r.type === 'invalid') return;
    const el = this.tileEls.get(r.tile)!;
    el.classList.add('moving');
    const speed = 55; // ms per cell
    // Follow the route through mirrors and portals; the last stretch is played below.
    await this.followPath(el, r.path, r.type === 'slide');
    if (r.type === 'slide') {
      el.classList.remove('moving');
      el.classList.add('bump');
      window.setTimeout(() => el.classList.remove('bump'), 220);
      sfx.bump();
      this.combo = 0;
      return;
    }
    if (r.type === 'match') {
      // Slide to touch the twin, then both burst.
      const d = r.dir;
      const stopX = r.to.x - DX[d];
      const stopY = r.to.y - DY[d];
      const last = r.path[r.path.length - 1];
      if (last.x !== stopX || last.y !== stopY) {
        // It went into a portal and met its twin waiting at the other end.
        await this.warpTo(el, stopX + DX[d] * 0.42, stopY + DY[d] * 0.42);
      } else {
        const ms = 80 + speed * this.dist(last, { x: stopX, y: stopY });
        this.place(el, stopX + DX[d] * 0.42, stopY + DY[d] * 0.42, ms);
        await wait(ms);
      }
      const partner = this.tileEls.get(r.partner)!;
      this.combo++;
      sfx.match(this.combo - 1);
      this.burst(r.to.x - DX[d] * 0.3, r.to.y - DY[d] * 0.3);
      if (this.combo >= 2) this.floatText(`Combo ×${this.combo}`, r.to.x, r.to.y);
      el.classList.add('vanish');
      partner.classList.add('vanish');
      this.unlockEls(r.unlocked);
      await wait(260);
      el.remove();
      partner.remove();
      this.tileEls.delete(r.tile);
      this.tileEls.delete(r.partner);
      return;
    }
    // exit
    const far = { x: r.to.x + DX[r.dir] * 0.6, y: r.to.y + DY[r.dir] * 0.6 };
    const ms = 80 + speed * this.dist(r.path[r.path.length - 1], r.to);
    this.place(el, far.x, far.y, ms);
    el.classList.add('leaving');
    this.unlockEls(r.unlocked);
    await wait(ms);
    el.remove();
    this.tileEls.delete(r.tile);
    if (r.trayPartner !== null) {
      // Show the tile landing next to its twin, then clear both.
      const shown = { ...this.state, tray: [...this.state.tray, r.trayPartner, r.tile].filter((v, i, a) => a.indexOf(v) === i) };
      const keep = this.state;
      this.state = shown;
      this.renderTray([r.tile]);
      this.state = keep;
      sfx.tray();
      await wait(180);
      this.trayEl.querySelectorAll('.tile').forEach((n, i) => {
        const tid = shown.tray[i];
        if (tid === r.tile || tid === r.trayPartner) n.classList.add('vanish');
      });
      this.combo++;
      sfx.match(this.combo - 1);
      await wait(260);
      this.renderTray();
    } else {
      sfx.tray();
      this.combo = 0;
      this.renderTray([r.tile]);
      await wait(120);
    }
  }

  /** Glide along each corner of a route; warps blink the tile from one portal to the other. */
  private async followPath(el: HTMLElement, path: PathPoint[], easeLast: boolean): Promise<void> {
    for (let i = 1; i < path.length; i++) {
      const p = path[i];
      if (p.warp) {
        await this.warpTo(el, p.x, p.y);
        continue;
      }
      const final = easeLast && i === path.length - 1;
      const ms = (final ? 80 : 30) + 55 * this.dist(path[i - 1], p);
      el.style.transitionTimingFunction = final ? '' : 'linear';
      this.place(el, p.x, p.y, ms);
      await wait(ms);
      if (this.level.mirrors?.some((m) => m.x === p.x && m.y === p.y)) sfx.bump();
    }
    el.style.transitionTimingFunction = '';
  }

  private async warpTo(el: HTMLElement, x: number, y: number): Promise<void> {
    el.classList.add('warping');
    sfx.hint();
    await wait(140);
    this.place(el, x, y, 0);
    void el.offsetWidth;
    el.classList.remove('warping');
    await wait(140);
  }

  private unlockEls(ids: number[]): void {
    if (!ids.length) return;
    sfx.unlock();
    for (const id of ids) {
      const e = this.tileEls.get(id);
      if (!e) continue;
      const t = this.state.tiles[id];
      e.classList.add('unlocking');
      window.setTimeout(() => {
        e.classList.remove('unlocking');
        if (t.where === 'board') this.paintTile(e, t);
      }, 320);
    }
  }

  private burst(x: number, y: number): void {
    const cx = (x + 0.5) * this.cw;
    const cy = (y + 0.5) * this.ch;
    for (let i = 0; i < 12; i++) {
      const p = h('div', { class: 'spark' });
      const a = (Math.PI * 2 * i) / 12 + Math.random() * 0.4;
      const d = this.cw * (0.6 + Math.random() * 0.7);
      p.style.left = `${cx}px`;
      p.style.top = `${cy}px`;
      p.style.setProperty('--dx', `${Math.cos(a) * d}px`);
      p.style.setProperty('--dy', `${Math.sin(a) * d}px`);
      p.style.setProperty('--hue', `${40 + Math.random() * 30}`);
      this.board.append(p);
      window.setTimeout(() => p.remove(), 700);
    }
  }

  private floatText(text: string, x: number, y: number): void {
    const f = h('div', { class: 'float-text' }, text);
    f.style.left = `${(x + 0.5) * this.cw}px`;
    f.style.top = `${y * this.ch}px`;
    this.board.append(f);
    window.setTimeout(() => f.remove(), 1100);
  }

  private afterMove(): void {
    const s = this.state;
    this.syncTiles();
    if (s.status === 'won') {
      this.ended = true;
      const helps = this.helps;
      const stars = helps === 0 ? 3 : helps <= 3 ? 2 : 1;
      sfx.win();
      this.board.classList.add('cleared');
      window.setTimeout(() => this.opts.onWin({ stars, moves: s.moves, helps }), 650);
    } else if (s.status !== 'playing') {
      sfx.lose();
      this.showLose(s.status);
    }
  }

  private showLose(status: GameState['status']): void {
    const [title, body] =
      status === 'lost-tray'
        ? ['The tray is full', 'Every tray slot filled up before twins could meet.']
        : status === 'lost-fuse'
          ? ['A fuse burned out', 'A burning tile was not cleared in time.']
          : status === 'lost-moves'
            ? ['Out of moves', 'The move limit ran out before the goal was met.']
            : ['No moves left', 'No tile on the board can move any more.'];
    const undo = h('button', { class: 'btn primary' }, 'Undo last move');
    const retry = h('button', { class: 'btn' }, 'Start over');
    const card = h(
      'div',
      { class: 'modal-wrap lose' },
      h('div', { class: 'modal' }, h('h2', {}, title), h('p', {}, body), h('div', { class: 'btn-row' }, undo, retry)),
    );
    undo.addEventListener('click', () => {
      card.remove();
      this.undo();
    });
    retry.addEventListener('click', () => {
      card.remove();
      this.restart();
    });
    this.el.append(card);
    this.opts.onLose();
  }

  undo(): void {
    if (this.busy || this.ended || !this.history.length) return;
    this.el.querySelector('.modal-wrap.lose')?.remove();
    this.state = this.history.pop()!;
    this.helps++;
    this.combo = 0;
    this.clearHint();
    this.dismissToast();
    this.renderBoard();
    this.layout();
  }

  restart(): void {
    if (this.busy || this.ended) return;
    this.el.querySelector('.modal-wrap.lose')?.remove();
    if (this.history.length) this.helps++;
    this.state = createState(this.level);
    this.history = [];
    this.combo = 0;
    this.tutorialStep = 0;
    this.clearHint();
    this.dismissToast();
    this.renderBoard();
    this.updateTip();
    this.layout();
  }

  private clearHint(): void {
    if (this.hinted !== null) this.tileEls.get(this.hinted)?.classList.remove('hinted');
    this.hinted = null;
  }

  hint(): void {
    if (this.busy || this.ended) return;
    if (this.level.tutorial && this.tutorialStep < this.level.tutorial.length) return;
    const hnt = findHint(this.level, this.state, this.history);
    sfx.hint();
    if (hnt.kind === 'tap') {
      this.clearHint();
      this.helps++;
      this.hinted = hnt.tile;
      this.tileEls.get(hnt.tile)?.classList.add('hinted');
    } else if (hnt.kind === 'undo') {
      const n = hnt.steps;
      this.flashTip(`No winning path from here. Undo ${n} move${n === 1 ? '' : 's'} to get back on track.`, {
        label: `Undo ${n} & show hint`,
        run: () => this.rewindAndHint(n),
      });
    }
  }

  /** Take back `steps` moves in one go (counted as a single help), then point at the next move. */
  private rewindAndHint(steps: number): void {
    if (this.busy || this.ended) return;
    const n = Math.min(steps, this.history.length);
    if (!n) return;
    this.el.querySelector('.modal-wrap.lose')?.remove();
    this.state = this.history[this.history.length - n];
    this.history.length -= n;
    this.helps++;
    this.combo = 0;
    this.clearHint();
    this.renderBoard();
    this.layout();
    this.hint();
  }
}
