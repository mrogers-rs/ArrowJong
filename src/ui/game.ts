import { applyMove, createState } from '../core/board';
import { findHint } from '../core/hint';
import { DX, DY, type GameState, type LevelDef, type MoveResult } from '../core/types';
import { sfx } from './audio';
import { h, icon, wait } from './dom';
import { DIR_NAMES, faceName, tileSvg } from './tileArt';

export interface GameOptions {
  level: LevelDef;
  title: string;
  subtitle: string;
  theme: string;
  onExit: () => void;
  onWin: (result: { stars: number; moves: number; helps: number }) => void;
  onLose: () => void;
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
    this.stage = h('div', { class: 'stage' }, this.board);
    const hasTip = !!(this.level.tip || this.level.tutorial?.length);
    this.tipEl = h('div', { class: `tip${hasTip ? '' : ' none'}`, 'aria-live': 'polite' });
    this.trayEl = h('div', { class: 'tray-slots' });
    const tray = h('div', { class: 'tray' }, h('div', { class: 'tray-label' }, 'Tray'), this.trayEl);

    const side = h('div', { class: 'side' }, this.tipEl, tray);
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
    for (const s of this.level.stones) {
      const st = h('div', { class: 'stone', 'aria-label': 'Stone' });
      st.style.left = `calc(${s.x} * var(--cw))`;
      st.style.top = `calc(${s.y} * var(--ch))`;
      this.board.append(st);
    }
    for (const t of this.state.tiles) {
      if (t.where !== 'board') continue;
      const el = h('div', {
        class: `tile${t.locked ? ' locked' : ''}`,
        'data-id': t.id,
        role: 'button',
        'aria-label': `${faceName(t.kind)}, arrow ${DIR_NAMES[t.dir]}${t.locked ? ', locked' : ''}`,
        html: `<div class="body">${tileSvg(t.kind, t.dir)}</div><div class="chain">${icon('lock')}</div>`,
      });
      this.place(el, t.x, t.y, 0);
      this.board.append(el);
      this.tileEls.set(t.id, el);
    }
    this.renderTray();
    this.markGuide();
  }

  private renderTray(popIds: number[] = []): void {
    this.trayEl.innerHTML = '';
    for (let i = 0; i < this.state.trayCap; i++) {
      const id = this.state.tray[i];
      const slot = h('div', { class: 'tray-slot' });
      if (id !== undefined) {
        const t = this.state.tiles[id];
        const el = h('div', {
          class: `tile mini${popIds.includes(id) ? ' drop' : ''}`,
          'aria-label': faceName(t.kind),
          html: `<div class="body">${tileSvg(t.kind, t.dir)}</div>`,
        });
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
  private flashTip(text: string): void {
    this.el.querySelector('.toast')?.remove();
    const t = h('div', { class: 'toast', role: 'status' }, text);
    this.el.append(t);
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.remove(), 2800);
  }

  private dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

  private async animate(r: MoveResult): Promise<void> {
    if (r.type === 'invalid') return;
    const el = this.tileEls.get(r.tile)!;
    el.classList.add('moving');
    const speed = 55; // ms per cell
    if (r.type === 'slide') {
      const ms = 80 + speed * this.dist(r.from, r.to);
      this.place(el, r.to.x, r.to.y, ms);
      await wait(ms);
      el.classList.remove('moving');
      el.classList.add('bump');
      window.setTimeout(() => el.classList.remove('bump'), 220);
      sfx.bump();
      this.combo = 0;
      return;
    }
    if (r.type === 'match') {
      // Slide to touch the twin, then both burst.
      const t = this.state.tiles[r.tile];
      const stopX = r.to.x - DX[t.dir];
      const stopY = r.to.y - DY[t.dir];
      const ms = 80 + speed * this.dist(r.from, { x: stopX, y: stopY });
      this.place(el, stopX + DX[t.dir] * 0.42, stopY + DY[t.dir] * 0.42, ms);
      await wait(ms);
      const partner = this.tileEls.get(r.partner)!;
      this.combo++;
      sfx.match(this.combo - 1);
      this.burst(r.to.x - DX[t.dir] * 0.3, r.to.y - DY[t.dir] * 0.3);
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
    const t = this.state.tiles[r.tile];
    const far = { x: r.to.x + DX[t.dir] * 0.6, y: r.to.y + DY[t.dir] * 0.6 };
    const ms = 80 + speed * this.dist(r.from, r.to);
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

  private unlockEls(ids: number[]): void {
    if (!ids.length) return;
    sfx.unlock();
    for (const id of ids) {
      const e = this.tileEls.get(id);
      if (!e) continue;
      e.classList.add('unlocking');
      window.setTimeout(() => e.classList.remove('locked', 'unlocking'), 320);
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
    if (s.status === 'won') {
      this.ended = true;
      const helps = this.helps;
      const stars = helps === 0 ? 3 : helps <= 3 ? 2 : 1;
      sfx.win();
      this.board.classList.add('cleared');
      window.setTimeout(() => this.opts.onWin({ stars, moves: s.moves, helps }), 650);
    } else if (s.status !== 'playing') {
      sfx.lose();
      this.showLose(s.status === 'lost-tray' ? 'The tray is full' : 'No moves left');
    }
  }

  private showLose(title: string): void {
    const body =
      title === 'The tray is full'
        ? 'Every tray slot filled up before twins could meet.'
        : 'No tile on the board can move any more.';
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
      this.flashTip(`No winning path from here. Undo ${n} move${n === 1 ? '' : 's'} to get back on track.`);
    }
  }
}
