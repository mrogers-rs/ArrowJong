import { BOSSES, CHAPTERS, INTROS, LEVEL_COUNT, chapterOf, flavorOf, getEndlessLevel, getLevel, type Intro } from '../core/levels';
import { EAST, GREEN, RED, WHITE, dots } from '../core/faces';
import { DOWN, LEFT, RIGHT, UP, type Dir } from '../core/types';
import { setSoundEnabled, sfx, unlockAudio } from './audio';
import { h, icon } from './dom';
import { Game, paintTile } from './game';
import { defaultProgress, loadProgress, saveProgress, type Progress } from './storage';
import { mirrorSvg, portalSvg, tileSvg } from './tileArt';
import type { TileState } from '../core/types';
import { attachBackdrop } from './backdrop';
import homeIconUrl from './mikerosoft-home.svg';
import { BoardError, fetchBoard, newPlayerId, postScore } from './leaderboard';
import { BOARD_SIZE, cleanInitials, initialsAllowed, type Board, type ScoreRow } from '../core/scores';

export class App {
  private progress: Progress = loadProgress();
  private game: Game | null = null;

  constructor(private root: HTMLElement) {
    setSoundEnabled(this.progress.sound);
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    // Return to MikeroSoft Games: shown on every screen, so it lives outside the screens.
    document.body.append(
      h('a', {
        class: 'ms-home',
        href: 'https://mikerosoftgames.pages.dev/#arrowjong',
        'aria-label': 'Return to MikeroSoft Games',
        title: 'Return to MikeroSoft Games',
        html: `<img src="${homeIconUrl}" alt="">`,
      }),
    );
    this.home();
  }

  private detachBackdrop: (() => void) | null = null;

  private show(el: HTMLElement): void {
    this.game?.destroy();
    this.game = null;
    this.detachBackdrop?.();
    this.root.innerHTML = '';
    this.root.append(el);
    const mode = el.classList.contains('home') ? 'home' : 'game';
    const theme = [...el.classList].find((c) => c.startsWith('theme-'))?.slice(6);
    this.detachBackdrop = attachBackdrop(el, { mode, seed: mode === 'home' ? 7 : 11, theme });
  }

  private save(): void {
    saveProgress(this.progress);
  }

  private totalStars(): number {
    return Object.values(this.progress.stars).reduce((a, b) => a + b, 0);
  }

  private soundButton(): HTMLButtonElement {
    const b = h('button', { class: 'icon-btn', 'aria-label': 'Sound' });
    const paint = () => (b.innerHTML = icon(this.progress.sound ? 'sound' : 'mute'));
    paint();
    b.addEventListener('click', () => {
      this.progress.sound = !this.progress.sound;
      setSoundEnabled(this.progress.sound);
      this.save();
      paint();
      sfx.tap();
    });
    return b;
  }

  private miniTile(kind: number, dir: Dir, cls = ''): HTMLElement {
    return h('div', { class: `tile deco ${cls}`, html: `<div class="body">${tileSvg(kind, dir)}</div>` });
  }

  /** A display tile with the badges of the later chapters (vane, fuse, gold, shroud, iron). */
  private fancyTile(kind: number, dir: Dir, extra: Partial<TileState>): HTMLElement {
    const t: TileState = { id: 0, kind, dir, x: 0, y: 0, locked: false, iron: false, spin: false, fuse: null, fog: false, gold: false, where: 'board', ...extra };
    const el = h('div');
    paintTile(el, t);
    el.classList.add('deco');
    return el;
  }

  home(): void {
    const next = Math.min(this.progress.unlocked, LEVEL_COUNT);
    const play = h('button', { class: 'btn primary big', html: `${icon('play')}<span>${this.progress.unlocked > 1 ? `Play level ${next}` : 'Play'}</span>` });
    play.addEventListener('click', () => this.startLevel(next));
    const levels = h('button', { class: 'btn', html: `${icon('grid')}<span>Levels</span>` });
    levels.addEventListener('click', () => this.levels());
    const how = h('button', { class: 'btn', html: `${icon('help')}<span>How to play</span>` });
    how.addEventListener('click', () => this.howTo());
    const endlessOpen = this.progress.unlocked > 15;
    const endless = h('button', {
      class: `btn${endlessOpen ? '' : ' locked'}`,
      html: `${icon(endlessOpen ? 'infinity' : 'lock')}<span>Endless${endlessOpen ? '' : ' (beat level 15)'}</span>`,
    });
    endless.addEventListener('click', () => endlessOpen && this.startEndless());
    const scores = h('button', { class: 'btn', html: `${icon('trophy')}<span>High scores</span>` });
    scores.addEventListener('click', () => this.scores());

    const deco = h(
      'div',
      { class: 'logo-tiles' },
      this.miniTile(RED, RIGHT, 'd1'),
      this.miniTile(dots(5), UP, 'd2'),
      this.miniTile(RED, LEFT, 'd3'),
    );

    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone;
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const reset = h('button', { class: 'reset-link' }, 'Reset progress');
    reset.addEventListener('click', () => this.confirmReset());
    const installTip =
      !standalone && ios
        ? h('p', { class: 'install-tip' }, 'Tip: tap Share, then “Add to Home Screen” to play full-screen, even offline.')
        : null;

    const el = h(
      'div',
      { class: 'screen home theme-grove' },
      h('div', { class: 'home-top' }, h('span'), this.soundButton()),
      h(
        'div',
        { class: 'home-main' },
        deco,
        h('h1', { class: 'logo' }, 'Arrow', h('span', {}, 'Jong')),
        h('p', { class: 'tagline' }, 'Slide the tiles. Match the twins. Clear the board.'),
        h('div', { class: 'menu' }, play, levels, how, endless, scores),
        h(
          'p',
          { class: 'stats' },
          `${icon('star', 'tiny')} ${this.totalStars()} / ${LEVEL_COUNT * 3}`,
        ),
        installTip,
        reset,
      ),
    );
    el.querySelector('.stats')!.innerHTML = `${icon('star', 'tiny')} ${this.totalStars()} of ${LEVEL_COUNT * 3} stars${
      this.progress.endlessBest ? ` · Endless best ${this.progress.endlessBest}` : ''
    }`;
    this.show(el);
    // Post stars won while offline, now that there may be a connection.
    this.syncStars().catch(() => {});
    // Build the next level while the player looks at the menu.
    window.setTimeout(() => getLevel(next), 60);
  }

  /** Ask before wiping stars and unlocked levels; the sound setting is kept. */
  private confirmReset(): void {
    const yes = h('button', { class: 'btn danger' }, 'Reset');
    const no = h('button', { class: 'btn primary' }, 'Keep my progress');
    const card = h(
      'div',
      { class: 'modal-wrap', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': 'Reset progress?' },
      h(
        'div',
        { class: 'modal' },
        h('h2', {}, 'Reset progress?'),
        h('p', {}, 'This clears every star, locks all levels again except level 1, and resets your Endless best on this device.'),
        h('p', { class: 'small' }, 'This cannot be undone.'),
        h('div', { class: 'btn-row' }, no),
        h('div', { class: 'btn-row' }, yes),
      ),
    );
    no.addEventListener('click', () => card.remove());
    card.addEventListener('click', (e) => e.target === card && card.remove());
    yes.addEventListener('click', () => {
      const { sound, initials, playerId, postedStars } = this.progress;
      this.progress = { ...defaultProgress(), sound, initials, playerId, postedStars };
      this.save();
      sfx.lose();
      this.home();
    });
    this.root.firstElementChild?.append(card);
    no.focus();
  }

  private playerId(): string {
    if (!this.progress.playerId) {
      this.progress.playerId = newPlayerId();
      this.save();
    }
    return this.progress.playerId;
  }

  /** Sends any stars earned since the last post (say, while offline). Resolves with the board, or null. */
  private async syncStars(): Promise<Board | null> {
    const stars = this.totalStars();
    if (!this.progress.initials || stars <= this.progress.postedStars) return null;
    const b = await postScore(this.playerId(), this.progress.initials, stars);
    this.progress.postedStars = Math.max(this.progress.postedStars, stars);
    this.save();
    return b;
  }

  /** "Not now" on the top-10 prompt holds until the app is next opened. */
  private boardPromptSnoozed = false;

  /**
   * After a level win: players on the board get their new total posted and their place shown
   * on the win card; a player without initials whose stars now make the top 10 is asked for them.
   * Any network failure is silent, since the game itself never needs the board.
   */
  private async boardAfterWin(winCard: HTMLElement): Promise<void> {
    const stars = this.totalStars();
    try {
      if (this.progress.initials) {
        const b = await this.syncStars();
        if (b?.me && winCard.isConnected) winCard.querySelector('.modal')?.append(this.placeLine(b.me.rank));
        return;
      }
      if (!stars || this.boardPromptSnoozed) return;
      const b = await fetchBoard(this.playerId());
      const last = b.top[BOARD_SIZE - 1];
      if (last && stars <= last.stars) return;
      if (!winCard.isConnected) return; // the player already moved on
      const rank = b.top.filter((r) => r.stars >= stars).length + 1;
      this.topTenPrompt(stars, rank);
    } catch {
      /* board unreachable: nothing to show */
    }
  }

  private placeLine(rank: number): HTMLElement {
    const text = rank <= BOARD_SIZE ? `You’re #${rank} on the global top ${BOARD_SIZE}!` : `Global rank #${rank}`;
    return h('p', { class: `place-line${rank <= BOARD_SIZE ? ' top' : ''}`, html: `${icon('trophy', 'tiny')} ${text}` });
  }

  private scoreRow(r: ScoreRow): HTMLElement {
    return h(
      'li',
      { class: `score-row${r.you ? ' you' : ''}${r.rank <= 3 ? ` top${r.rank}` : ''}` },
      h('span', { class: 'rank' }, String(r.rank)),
      h('span', { class: 'ini' }, r.initials),
      h('span', { class: 'pts', html: `${r.stars} ${icon('star', 'tiny')}` }),
    );
  }

  private initialsInput(): HTMLInputElement {
    const input = h('input', {
      class: 'ini-input',
      type: 'text',
      maxlength: 3,
      autocomplete: 'off',
      autocapitalize: 'characters',
      spellcheck: 'false',
      'aria-label': 'Your initials',
      placeholder: 'AAA',
      value: this.progress.initials,
    });
    input.addEventListener('input', () => {
      input.value = input.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
    });
    return input;
  }

  /** Checks typed initials; returns them, or a message saying what is wrong. */
  private checkInitials(raw: string): { ok: string } | { error: string } {
    const ini = cleanInitials(raw);
    if (!ini) return { error: 'Please enter three letters.' };
    if (!initialsAllowed(ini)) return { error: 'Please choose other initials.' };
    return { ok: ini };
  }

  /** Shown over the win card when a player without initials has just earned a top-10 place. */
  private topTenPrompt(stars: number, rank: number): void {
    const input = this.initialsInput();
    const post = h('button', { class: 'btn primary', html: `${icon('trophy')}<span>Post</span>` });
    const later = h('button', { class: 'btn' }, 'Not now');
    const note = h('p', { class: 'small' }, `Your ${stars} stars put you at #${rank}. Enter three initials to claim your place.`);
    const modal = h(
      'div',
      { class: 'modal top-ten' },
      h('div', { class: 'badge' }, 'High score'),
      h('h2', { html: `${icon('trophy', 'boss-crown')}<br>You made the top ${BOARD_SIZE}!` }),
      note,
      h('div', { class: 'ini-row' }, input),
      h('div', { class: 'btn-row' }, post),
      h('div', { class: 'btn-row' }, later),
    );
    const card = h('div', { class: 'modal-wrap', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'You made the top 10' }, modal);
    later.addEventListener('click', () => {
      this.boardPromptSnoozed = true;
      card.remove();
    });
    const submit = async () => {
      const check = this.checkInitials(input.value);
      if ('error' in check) return void (note.textContent = check.error);
      post.disabled = true;
      note.textContent = 'Posting…';
      try {
        const b = await postScore(this.playerId(), check.ok, stars);
        this.progress.initials = check.ok;
        this.progress.postedStars = Math.max(this.progress.postedStars, stars);
        this.save();
        sfx.win();
        // Show where they landed.
        const done = h('button', { class: 'btn primary' }, 'Continue');
        done.addEventListener('click', () => card.remove());
        modal.replaceChildren(
          h('div', { class: 'badge' }, 'High score'),
          h('h2', {}, 'Global top 10'),
          b.me ? this.placeLine(b.me.rank) : '',
          h('ol', { class: 'score-list light' }, ...b.top.map((r) => this.scoreRow(r))),
          b.me && b.me.rank > BOARD_SIZE ? h('ol', { class: 'score-list light' }, this.scoreRow(b.me)) : '',
          h('p', { class: 'small' }, 'Your stars update on the board after every win.'),
          h('div', { class: 'btn-row' }, done),
        );
        done.focus();
      } catch (e) {
        note.textContent = e instanceof BoardError ? e.message : 'Something went wrong. Try again.';
        post.disabled = false;
      }
    };
    post.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => e.key === 'Enter' && submit());
    this.root.firstElementChild?.append(card);
  }

  /** The global top 10, ranked by total stars, with initials entry to join it. */
  scores(): void {
    const back = h('button', { class: 'icon-btn', 'aria-label': 'Back', html: icon('back') });
    back.addEventListener('click', () => this.home());
    const list = h('ol', { class: 'score-list', 'aria-live': 'polite' });
    const status = h('p', { class: 'score-status' }, 'Loading the high scores…');
    const mine = h('div', { class: 'score-me' });
    const panel = h('div', { class: 'score-panel' });
    const stars = this.totalStars();

    const row = (r: ScoreRow) => this.scoreRow(r);

    const render = (b: Board) => {
      list.innerHTML = '';
      for (const r of b.top) list.append(row(r));
      for (let i = b.top.length; i < BOARD_SIZE; i++) {
        list.append(h('li', { class: 'score-row empty' }, h('span', { class: 'rank' }, String(i + 1)), h('span', { class: 'ini' }, '---'), h('span', { class: 'pts' }, '')));
      }
      status.textContent = b.top.length ? '' : 'No scores yet. Be the first!';
      mine.innerHTML = '';
      if (b.me && !b.top.some((r) => r.you)) mine.append(h('p', { class: 'small' }, 'Your place'), h('ol', { class: 'score-list' }, row(b.me)));
    };
    const failed = (e: unknown) => {
      status.textContent = e instanceof Error ? e.message : 'Can’t reach the high score board.';
    };

    const form = () => {
      panel.innerHTML = '';
      const input = this.initialsInput();
      const post = h('button', { class: 'btn primary', html: `${icon('trophy')}<span>Post my score</span>` });
      const note = h('p', { class: 'small' }, stars ? `Enter three initials to post your ${stars} stars.` : 'Win a level to earn stars, then post them here.');
      const submit = async () => {
        const check = this.checkInitials(input.value);
        if ('error' in check) return void (note.textContent = check.error);
        const ini = check.ok;
        if (!stars) return void (note.textContent = 'Win a level first to earn some stars.');
        post.disabled = true;
        note.textContent = 'Posting…';
        try {
          const b = await postScore(this.playerId(), ini, stars);
          this.progress.initials = ini;
          this.progress.postedStars = Math.max(this.progress.postedStars, stars);
          this.save();
          sfx.win();
          render(b);
          joined();
        } catch (e) {
          note.textContent = e instanceof BoardError ? e.message : 'Something went wrong. Try again.';
          post.disabled = false;
        }
      };
      post.addEventListener('click', submit);
      input.addEventListener('keydown', (e) => e.key === 'Enter' && submit());
      panel.append(note, h('div', { class: 'ini-row' }, input, post));
    };

    const joined = () => {
      panel.innerHTML = '';
      const change = h('button', { class: 'reset-link' }, 'Change initials');
      change.addEventListener('click', form);
      panel.append(
        h('p', { class: 'small', html: `Posting as <b>${this.progress.initials}</b> with ${stars} ${icon('star', 'tiny')}. New stars are added after every win.` }),
        change,
      );
    };

    if (this.progress.initials) joined();
    else form();

    const el = h(
      'div',
      { class: 'screen scores theme-grove' },
      h('header', { class: 'topbar' }, back, h('div', { class: 'titles' }, h('div', { class: 'lvl' }, 'High scores')), h('div', { class: 'actions' }, this.soundButton())),
      h(
        'div',
        { class: 'score-card' },
        h('h2', { html: `${icon('trophy')} Top ${BOARD_SIZE}` }),
        h('p', { class: 'small' }, 'Every player, everywhere, ranked by total stars.'),
        status,
        list,
        mine,
        panel,
      ),
    );
    this.show(el);

    // Show the board, sending this device's newest total first if it has joined.
    const id = this.playerId();
    const ini = this.progress.initials;
    const load = ini && stars > this.progress.postedStars ? postScore(id, ini, stars) : fetchBoard(id);
    load
      .then((b) => {
        if (ini && stars > this.progress.postedStars) {
          this.progress.postedStars = stars;
          this.save();
        }
        render(b);
      })
      .catch(failed);
  }

  levels(): void {
    const back = h('button', { class: 'icon-btn', 'aria-label': 'Back', html: icon('back') });
    back.addEventListener('click', () => this.home());
    const list = h('div', { class: 'chapters' });
    for (const c of CHAPTERS) {
      const grid = h('div', { class: 'level-grid' });
      for (let n = c.first; n <= c.last; n++) {
        const open = n <= this.progress.unlocked;
        const stars = this.progress.stars[n] ?? 0;
        const flavor = flavorOf(n);
        const boss = flavor === 'boss';
        const mark = boss ? icon('crown', 'mark') : flavor === 'gold' ? icon('crown', 'mark gold') : flavor === 'par' ? icon('clock', 'mark par') : '';
        const b = h('button', {
          class: `level-btn${open ? '' : ' locked'}${boss ? ' boss' : ''}${n === this.progress.unlocked ? ' current' : ''}`,
          'aria-label': `Level ${n}${boss ? `, boss: ${BOSSES[n].name}` : ''}${flavor === 'gold' ? ', gold level' : ''}${flavor === 'par' ? ', move limit' : ''}${open ? '' : ', locked'}`,
          html: open
            ? `${mark}<span class="n">${n}</span><span class="st">${[1, 2, 3].map((i) => icon('star', i <= stars ? 'on' : 'off')).join('')}</span>`
            : boss
              ? icon('crown')
              : icon('lock'),
        });
        if (open) b.addEventListener('click', () => this.startLevel(n));
        grid.append(b);
      }
      const sealed = c.first > this.progress.unlocked;
      list.append(
        h(
          'section',
          { class: `chapter theme-${c.theme}${sealed ? ' sealed' : ''}` },
          h('h2', {}, c.name),
          c.blurb ? h('p', { class: 'blurb' }, sealed ? `Opens after level ${c.first - 1}` : c.blurb) : null,
          grid,
        ),
      );
    }
    const el = h(
      'div',
      { class: 'screen levels theme-grove' },
      h('header', { class: 'topbar' }, back, h('div', { class: 'titles' }, h('div', { class: 'lvl' }, 'Levels')), h('div', { class: 'actions' }, this.soundButton())),
      list,
    );
    this.show(el);
    el.querySelector('.current')?.scrollIntoView({ block: 'center' });
  }

  private howTo(): void {
    const row = (kind: number, dir: Dir, text: string, extra = '') =>
      h('div', { class: 'how-row' }, this.miniTile(kind, dir, extra), h('p', {}, text));
    const close = h('button', { class: 'btn primary' }, 'Try the tutorial');
    const done = h('button', { class: 'btn' }, 'Close');
    const card = h(
      'div',
      { class: 'modal-wrap' },
      h(
        'div',
        { class: 'modal how' },
        h('h2', {}, 'How to play'),
        row(RED, RIGHT, 'Tap a tile and it slides the way its arrow points, until something stops it.'),
        row(GREEN, UP, 'If it runs into its twin, both tiles clear. Clear the whole board to win.'),
        row(EAST, DOWN, 'If nothing is in the way, it leaves the board and waits in the tray. Twins in the tray clear too, but a full tray ends the round.'),
        row(WHITE, LEFT, 'Locked tiles can’t be tapped until a tile next to them is cleared. Stones never move.', 'locked'),
        h('p', { class: 'small' }, 'Finish without undo or hints for 3 stars.'),
        h('div', { class: 'btn-row' }, close, done),
      ),
    );
    close.addEventListener('click', () => {
      card.remove();
      this.startLevel(1);
    });
    done.addEventListener('click', () => card.remove());
    this.root.firstElementChild?.append(card);
  }

  private showIntro(intro: Intro, then: () => void): void {
    const pic = h('div', { class: 'intro-pic' });
    if (intro.key === 'stones') pic.append(h('div', { class: 'stone deco-stone' }), this.miniTile(RED, LEFT));
    else if (intro.key === 'locks') pic.append(this.miniTile(GREEN, RIGHT, 'locked'), this.miniTile(GREEN, LEFT));
    else if (intro.key === 'dots') pic.append(this.miniTile(dots(3), UP), this.miniTile(dots(8), UP));
    else if (intro.key === 'bamboo') pic.append(this.miniTile(16 + 2, UP), this.miniTile(16 + 6, UP));
    else if (intro.key === 'chars') pic.append(this.miniTile(25 + 1, UP), this.miniTile(25 + 8, UP));
    else if (intro.key === 'fog') pic.append(this.fancyTile(dots(4), RIGHT, { fog: true }), this.fancyTile(dots(4), LEFT, {}));
    else if (intro.key === 'gold') pic.append(this.fancyTile(RED, RIGHT, { gold: true }), this.fancyTile(RED, LEFT, { gold: true }));
    else if (intro.key === 'fuse') pic.append(this.fancyTile(GREEN, RIGHT, { fuse: 5 }), this.fancyTile(GREEN, LEFT, { fuse: 2 }));
    else if (intro.key === 'spin') pic.append(this.fancyTile(EAST, UP, { spin: true }), this.fancyTile(EAST, RIGHT, { spin: true }));
    else if (intro.key === 'iron') pic.append(this.fancyTile(WHITE, RIGHT, { locked: true, iron: true }), this.fancyTile(WHITE, LEFT, {}));
    else if (intro.key === 'mirror') {
      pic.append(this.fancyTile(RED, RIGHT, {}), h('div', { class: 'floor mirror', html: mirrorSvg('/') }));
    } else if (intro.key === 'portal') {
      pic.append(h('div', { class: 'floor portal p0', html: portalSvg(0) }), this.fancyTile(dots(2), LEFT, {}), h('div', { class: 'floor portal p0', html: portalSvg(0) }));
    } else if (intro.key === 'par') {
      pic.append(h('span', { class: 'chip', html: `${icon('clock', 'tiny')} 12 moves left` }));
    } else {
      const slots = h('div', { class: 'tray-slots demo' });
      const n = intro.key === 'tray3' ? 3 : 4;
      for (let i = 0; i < n; i++) slots.append(h('div', { class: 'tray-slot' }));
      pic.append(slots);
    }
    const ok = h('button', { class: 'btn primary' }, 'Got it');
    const card = h(
      'div',
      { class: 'modal-wrap' },
      h('div', { class: 'modal intro' }, h('div', { class: 'badge' }, 'New'), h('h2', {}, intro.title), pic, h('p', {}, intro.body), ok),
    );
    ok.addEventListener('click', () => {
      card.remove();
      if (!this.progress.seenIntros.includes(intro.key)) this.progress.seenIntros.push(intro.key);
      this.save();
      then();
    });
    this.root.firstElementChild?.append(card);
  }

  private showBoss(n: number): void {
    const boss = BOSSES[n];
    const ok = h('button', { class: 'btn primary' }, 'Face it');
    const card = h(
      'div',
      { class: 'modal-wrap' },
      h(
        'div',
        { class: 'modal intro boss' },
        h('div', { class: 'badge' }, 'Boss level'),
        h('h2', {}, boss.name),
        h('div', { class: 'intro-pic', html: icon('crown', 'boss-crown') }),
        h('p', {}, boss.twist),
        ok,
      ),
    );
    ok.addEventListener('click', () => {
      card.remove();
      this.progress.seenIntros.push(`boss-${n}`);
      this.save();
    });
    this.root.firstElementChild?.append(card);
  }

  startLevel(n: number): void {
    const level = getLevel(n);
    const ch = chapterOf(n);
    const game = new Game({
      level,
      title: `Level ${n}`,
      subtitle: level.name ? `Tutorial · ${level.name}` : BOSSES[n] ? `${ch.name} · ${BOSSES[n].name}` : ch.name,
      theme: ch.theme,
      onExit: () => this.home(),
      onLose: () => {},
      onWin: (r) => this.win(n, r),
    });
    this.show(game.el);
    this.game = game;
    game.layout();
    const intro = INTROS[n];
    const bossKey = `boss-${n}`;
    if (intro && !this.progress.seenIntros.includes(intro.key)) this.showIntro(intro, () => {});
    else if (BOSSES[n] && !this.progress.seenIntros.includes(bossKey)) this.showBoss(n);
    // Warm up the next level in the background.
    window.setTimeout(() => n < LEVEL_COUNT && getLevel(n + 1), 400);
  }

  private win(n: number, r: { stars: number; moves: number; helps: number }): void {
    const best = Math.max(this.progress.stars[n] ?? 0, r.stars);
    this.progress.stars[n] = best;
    if (n >= this.progress.unlocked) this.progress.unlocked = Math.min(n + 1, LEVEL_COUNT + 1);
    this.save();
    const last = n >= LEVEL_COUNT;
    const chapterDone = CHAPTERS.find((c) => c.last === n);
    const next = h('button', { class: 'btn primary', html: last ? `${icon('infinity')}<span>Play Endless</span>` : `<span>Next level</span>${icon('next')}` });
    const menu = h('button', { class: 'btn' }, 'Levels');
    const replay = h('button', { class: 'btn' }, 'Replay');
    const board = h('button', { class: 'board-link', html: `${icon('trophy', 'tiny')}<span>High scores</span>` });
    const stars = h('div', { class: 'stars-big' });
    [1, 2, 3].forEach((i) => stars.append(h('span', { class: `s s${i}${i <= r.stars ? ' on' : ''}`, html: icon('star') })));
    const msg = last
      ? 'You beat every level. Endless mode awaits!'
      : chapterDone
        ? `${chapterDone.name} complete!`
        : r.stars === 3
          ? 'Perfect, no help needed.'
          : r.helps
            ? `You used help ${r.helps === 1 ? 'once' : `${r.helps} times`}. Clear it with no undo or hints for 3 stars!`
            : 'Cleared!';
    const card = h(
      'div',
      { class: 'modal-wrap win' },
      h('div', { class: 'modal' }, h('h2', {}, 'Board cleared'), stars, h('p', {}, msg), h('p', { class: 'small' }, `${r.moves} moves`), h('div', { class: 'btn-row' }, next), h('div', { class: 'btn-row' }, replay, menu), board),
    );
    next.addEventListener('click', () => (last ? this.startEndless() : this.startLevel(n + 1)));
    menu.addEventListener('click', () => this.levels());
    replay.addEventListener('click', () => this.startLevel(n));
    board.addEventListener('click', () => this.scores());
    this.root.firstElementChild?.append(card);
    void this.boardAfterWin(card);
  }

  private startEndless(): void {
    const seed = this.progress.endlessSeed;
    const level = getEndlessLevel(seed);
    const streak = this.progress.endlessBest;
    const game = new Game({
      level,
      title: `Endless #${seed}`,
      subtitle: streak ? `Best run: ${streak}` : 'How far can you go?',
      theme: 'dragon',
      onExit: () => this.home(),
      onLose: () => {},
      onWin: () => {
        this.progress.endlessSeed = seed + 1;
        this.progress.endlessBest = Math.max(this.progress.endlessBest, seed);
        this.save();
        const next = h('button', { class: 'btn primary', html: `<span>Next board</span>${icon('next')}` });
        const home = h('button', { class: 'btn' }, 'Home');
        const card = h(
          'div',
          { class: 'modal-wrap win' },
          h('div', { class: 'modal' }, h('h2', {}, 'Board cleared'), h('p', {}, `Endless board ${seed} done.`), h('div', { class: 'btn-row' }, next, home)),
        );
        next.addEventListener('click', () => this.startEndless());
        home.addEventListener('click', () => this.home());
        this.root.firstElementChild?.append(card);
      },
    });
    this.show(game.el);
    this.game = game;
    game.layout();
  }
}
