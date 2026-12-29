import type { Action } from '../core/InputManager';
import { DEFAULT_BINDINGS } from '../core/InputManager';
import { goalDef, levelOf } from '../core/Progression';
import { classOf, cleanName, type Goal, type Loadout, type NightBook, type Progress, type SavedRun, type Settings } from '../core/Storage';
import type { Difficulty, MapId, MatchConfig, ModeId, TimeOfDay, WeaponId } from '../core/types';
import { fmt, lap, setLang, t, tx } from '../i18n';
import { PLAYABLE } from '../maps';
import { accentOf } from '../maps/accents';
import type { Session } from '../net/Session';
import { cleanCode } from '../net/Transport';
import { WEAPON_DEFS } from '../weapons/WeaponDefs';
import { crossParts } from './Crosshair';
import { ClassEditor } from './Classes';
import { fill, h } from './dom';
import { table } from './Hud';
import { gunName, gunPicture, sign } from './icons';
import { keyName } from './keys';
import { MAX_BOTS, rangeOf, rulesOf } from '../modes/rules';
import { savedLine, workshop, type Shopper } from './Night';

export type Screen = 'home' | 'loadout' | 'workshop' | 'profile' | 'settings' | 'room';
export interface MenuHost extends Shopper {
  book: NightBook;
  settings: Settings;
  loadout: Loadout;
  progress: Progress;
  session: Session | null;
  pick: MatchConfig;
  hasCustom: boolean;
  changed(what: 'settings' | 'loadout' | 'pick'): void;
  play(): void;
  /** The night shift to go on with on a map. */
  savedOn(map: MapId): SavedRun | null;
  continueRun(): void;
  newRun(): void;
  tutorial(): void;
  range(): void;
  dailyRun(): void;
  editor(): void;
  createRoom(): void;
  joinRoom(code: string): void;
  leaveRoom(): void;
  invite(): string;
  capture(cb: (code: string) => void): void;
  sound(k: 'hover' | 'click' | 'back' | 'start'): void;
  screen(s: Screen): void;
}
const MODES: ModeId[] = ['zombies', 'tdm', 'ffa', 'domination', 'elimination', 'gunladder', 'duel', 'parcours'];
const accentCss = (m: MapId): string => `#${accentOf(m).main.toString(16).padStart(6, '0')}`;
export const thumb = (m: MapId): string => `${import.meta.env.BASE_URL}maps/${m}.webp`;

/** The name of the game gets wider letter by letter, like something picking up speed. */
export function wordmark(): HTMLElement {
  const w = 'Velocity';
  return h(
    'span',
    { class: 'mark', role: 'img', 'aria-label': 'Velocity' },
    ...[...w].map((c, i) => h('span', { style: `--w:${62 + (63 * i) / (w.length - 1)}%`, 'aria-hidden': 'true' }, c))
  );
}

/** The rules of a match in a few words. */
export function rulesLine(c: MatchConfig): string {
  const r = rangeOf(c.mode);
  const n = rulesOf(c);
  return [
    c.mode !== 'parcours' && tx(`d_${c.difficulty}`),
    r.bots && (n.bots === 0 ? t('r_bots_0') : n.bots === 1 ? t('r_bots_1') : t('r_bots_n', { n: n.bots })),
    r.goals && t('r_goal_n', { n: n.goal }),
    r.minutes && t('r_time_n', { n: n.minutes }),
    tx(`t_${c.time}`),
  ]
    .filter(Boolean)
    .join(', ');
}

/** One task with its way so far. */
export const goalRow = (x: Goal): HTMLElement =>
  h(
    'div',
    { class: `goal${x.done ? ' done' : ''}` },
    h('span', null, tx(`g_${x.id}`, { n: x.need })),
    h('span', { class: 'num' }, x.done ? `+${goalDef(x.id)?.xp ?? 0}` : `${x.n}/${x.need}`),
    h('div', { class: 'meter', style: `--v:${x.n / x.need}` })
  );

export class Menu {
  public readonly el: HTMLElement;
  public screen: Screen = 'home';
  /** Loadout during a match: only a way back, no other pages. */
  public inGame = false;
  private body = h('main', { style: 'display:contents' });
  private nav = h('nav', null);
  private who = h('button', { class: 'who', 'aria-label': t('profile'), onclick: () => this.go('profile') });
  /** The settings of the match are open on the first page. */
  private tuning = false;
  private editor: ClassEditor;
  private tab: 'controls' | 'video' | 'audio' | 'game' | 'access' = 'controls';

  constructor(
    root: HTMLElement,
    private g: MenuHost
  ) {
    this.editor = new ClassEditor(g);
    this.el = h(
      'div',
      { class: 'menu' },
      h(
        'header',
        { class: 'top' },
        h('button', { onclick: () => (this.inGame ? g.screen('home') : this.go('home')), 'aria-label': 'Velocity' }, wordmark()),
        this.nav,
        this.who
      ),
      this.body
    );
    root.append(this.el);
    this.el.addEventListener('pointerover', (e) => {
      const b = (e.target as Element).closest?.('button');
      if (b && !b.contains(e.relatedTarget as Node | null)) g.sound('hover');
    });
  }
  get shows(): 'gun' | 'knife' | 'outfit' {
    return this.editor.shows;
  }
  /** The class that is being edited. */
  get kit() {
    return this.editor.kit;
  }
  /** The gun that lies on the bench of the class editor. */
  get gun(): WeaponId {
    return this.editor.gun;
  }
  /** Where the gun may lie, in pixels of the window. */
  view(): DOMRect {
    return this.editor.space.getBoundingClientRect();
  }
  pins(at: number[][]): void {
    this.editor.pins(at);
  }
  show(on: boolean): void {
    this.el.hidden = !on;
    if (on) this.render();
  }
  go(s: Screen): void {
    if (s !== this.screen) this.g.sound(s === 'home' ? 'back' : 'click');
    this.screen = s;
    this.render();
    this.g.screen(s);
  }

  render(): void {
    const tabs: [Screen, string][] = [
      ['home', t('play')],
      ['room', t('together')],
      ['loadout', t('classes')],
      ['workshop', t('workshop')],
      ['settings', t('settings')],
    ];
    if (this.inGame) fill(this.nav, h('button', { onclick: () => this.g.screen('home') }, t('back')));
    else
      fill(
        this.nav,
        ...tabs.map(([s, label]) =>
          h('button', { 'aria-current': this.screen === s ? 'page' : undefined, onclick: () => this.go(s) }, label)
        )
      );
    const l = levelOf(this.g.progress.xp);
    this.who.setAttribute('aria-label', t('profile'));
    if (this.screen === 'profile') this.who.setAttribute('aria-current', 'page');
    else this.who.removeAttribute('aria-current');
    this.who.hidden = this.inGame;
    fill(this.who, h('span', null, this.g.settings.playerName), h('b', null, t('level', { n: l.level })));
    this.el.classList.toggle('solid', this.screen !== 'home' && this.screen !== 'loadout');
    this.el.classList.toggle('gear', this.screen === 'loadout');
    const make = {
      home: () => this.home(),
      loadout: () => this.editor.view(),
      workshop: () => this.workshop(),
      profile: () => this.profile(),
      settings: () => this.settings_(),
      room: () => this.room(),
    }[this.screen];
    fill(this.body, make());
  }

  /** Redraw after a message from the network, without taking the focus away while someone types. */
  renderSoft(): void {
    if (this.el.hidden || document.activeElement instanceof HTMLInputElement) return;
    const i = [...this.body.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    this.render();
    if (i >= 0) this.body.querySelectorAll('button')[i]?.focus();
  }
  /** A row of choices that works with arrow keys. */
  private radio<T extends string>(
    cls: string,
    label: string,
    items: readonly T[],
    now: () => T,
    show: (v: T) => (Node | string)[],
    pick: (v: T) => void,
    opts: { style?: (v: T) => string | undefined; disabled?: boolean } = {}
  ): HTMLElement {
    const box = h('div', { class: cls, role: 'radiogroup', 'aria-label': label });
    const btns = items.map((v) => {
      const b = h(
        'button',
        { role: 'radio', type: 'button', style: opts.style?.(v), disabled: opts.disabled, onclick: () => choose(v) },
        ...show(v)
      );
      return b;
    });
    const sync = () =>
      items.forEach((v, i) => {
        const on = v === now();
        btns[i].setAttribute('aria-checked', String(on));
        btns[i].tabIndex = on ? 0 : -1;
      });
    const choose = (v: T) => {
      if (v === now()) return;
      this.g.sound('click');
      pick(v);
      sync();
    };
    box.addEventListener('keydown', (e) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const i = (items.indexOf(now()) + d + items.length) % items.length;
      choose(items[i]);
      btns[i].focus();
    });
    box.append(...btns);
    sync();
    return box;
  }

  // ---- home ----------------------------------------------------------------

  private home(): HTMLElement {
    const g = this.g;
    const p = g.pick;
    const guest = !!g.session && !g.session.isHost;
    const maps: MapId[] = g.hasCustom ? [...PLAYABLE, 'custom'] : [...PLAYABLE];
    const go = h('div', { class: 'go' });
    const say = () => this.card(go, guest, say);
    const modes = this.radio<ModeId>(
      'modes',
      t('play'),
      MODES,
      () => p.mode,
      (v) => [tx(`m_${v}`)],
      (v) => {
        p.mode = v;
        // Another mode counts in other numbers
        Object.assign(p, rulesOf({ mode: v, bots: p.bots }));
        // The night shift belongs to the night
        if (v === 'zombies') p.time = 'night';
        g.changed('pick');
        say();
      },
      { disabled: guest }
    );
    const strip = this.radio<MapId>(
      'maps',
      'Map',
      maps,
      () => p.mapId,
      (v) => [h('span', null, tx(`map_${v}`))],
      (v) => {
        p.mapId = v;
        g.changed('pick');
        say();
      },
      { style: (v) => `--accent:${accentCss(v)};${v === 'custom' ? '' : `background-image:url(${thumb(v)})`}`, disabled: guest }
    );
    say();
    // On a small screen the strip is longer than the page
    requestAnimationFrame(() => {
      const on = strip.querySelector<HTMLElement>('[aria-checked="true"]');
      if (on) strip.scrollLeft = on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2;
    });
    return h('div', { class: 'home' }, modes, strip, go);
  }
  /** Right of the picture: what is about to be played, two things to change about it, and the way in. */
  private card(box: HTMLElement, guest: boolean, again: () => void): void {
    const g = this.g;
    const p = g.pick;
    const night = p.mode === 'zombies';
    const kit = night ? g.loadout.night : classOf(g.loadout);
    const first = night ? kit.secondary : kit.primary;
    const best = p.mode === 'zombies' ? g.progress.maps[p.mapId]?.round : 0;
    const open = this.tuning && !guest;
    const turn = (on: boolean) => {
      g.sound(on ? 'click' : 'back');
      this.tuning = on;
      again();
      box.querySelector<HTMLElement>(on ? '.rules [tabindex="0"], .rules button' : '.set-now')?.focus({ preventScroll: true });
    };
    fill(
      box,
      h(
        'div',
        { class: 'about' },
        h('h1', null, tx(`map_${p.mapId}`)),
        !open && h('p', null, tx(`md_${p.mode}`)),
        !open && !!best && h('p', { class: 'num record' }, t('best_round', { n: best }))
      ),
      open
        ? h(
            'section',
            { class: 'rules', 'aria-label': t('rules') },
            this.rules(),
            h('button', { class: 'btn', onclick: () => turn(false) }, t('rules_done'))
          )
        : h(
            'div',
            { class: 'nows' },
            h(
              'button',
              { class: 'set-now', disabled: guest, onclick: () => turn(true) },
              h('span', null, h('small', null, t('rules')), rulesLine(p)),
              sign('sliders')
            ),
            h(
              'button',
              { class: 'kit-now', onclick: () => this.go('loadout') },
              h('span', null, h('small', null, t('class_now')), night ? t('m_zombies') : kit.name),
              h('small', null, night ? gunName(first) : `${gunName(kit.primary)}, ${gunName(kit.secondary)}`),
              gunPicture(first, this.g.progress.skins[first])
            )
          ),
      this.start(guest)
    );
  }
  /** Everything a match can be set to, one line for each. */
  private rules(): HTMLElement {
    const g = this.g;
    const p = g.pick;
    const r = rangeOf(p.mode);
    const box = h('div', { class: 'rulelist' });
    const line = (label: string, ctl: HTMLElement) => h('div', { class: 'rule' }, h('span', { 'aria-hidden': 'true' }, label), ctl);
    const set = () => g.changed('pick');
    const numbers = (label: string, of: readonly number[], now: () => number, pick: (n: number) => void) =>
      line(
        label,
        this.radio<string>(
          'pick num',
          label,
          of.map(String),
          () => String(now()),
          (v) => [v],
          (v) => {
            pick(Number(v));
            set();
          }
        )
      );
    const rows: (HTMLElement | false)[] = [
      p.mode !== 'parcours' &&
        line(
          t('difficulty'),
          this.radio<Difficulty>(
            'pick',
            t('difficulty'),
            ['recruit', 'mercenary', 'veteran'],
            () => p.difficulty,
            (v) => [tx(`d_${v}`)],
            (v) => {
              p.difficulty = v;
              set();
            }
          )
        ),
      !!r.bots && line(t('r_bots'), this.stepper(g.session ? 0 : 1, MAX_BOTS)),
      !!r.goals &&
        numbers(
          t(p.mode === 'elimination' ? 'r_rounds' : 'r_goal'),
          r.goals.of,
          () => rulesOf(p).goal,
          (n) => (p.goal = n)
        ),
      !!r.minutes &&
        numbers(
          t('r_time'),
          r.minutes.of,
          () => rulesOf(p).minutes,
          (n) => (p.minutes = n)
        ),
      line(
        t('time'),
        this.radio<TimeOfDay>(
          'pick',
          t('time'),
          ['day', 'dusk', 'night'],
          () => p.time,
          (v) => [tx(`t_${v}`)],
          (v) => {
            p.time = v;
            set();
          }
        )
      ),
    ];
    fill(box, ...rows);
    return box;
  }
  /** Less, the number, more. A bar below shows how full the map gets. */
  private stepper(min: number, max: number): HTMLElement {
    const p = this.g.pick;
    const out = h('output', { class: 'num' });
    const step = (d: number) => {
      const n = Math.min(max, Math.max(min, p.bots + d));
      if (n === p.bots) return;
      p.bots = n;
      this.g.sound('click');
      this.g.changed('pick');
      sync();
    };
    const less = h('button', { type: 'button', 'aria-label': t('r_less'), onclick: () => step(-1) }, '−');
    const more = h('button', { type: 'button', 'aria-label': t('r_more'), onclick: () => step(1) }, '+');
    const box = h('div', { class: 'stepper', role: 'group', 'aria-label': t('r_bots') }, less, out, more);
    const sync = () => {
      out.textContent = String(p.bots);
      box.style.setProperty('--v', String((p.bots - min) / (max - min)));
      less.classList.toggle('end', p.bots <= min);
      more.classList.toggle('end', p.bots >= max);
    };
    sync();
    return box;
  }
  /** The way into the match. The night shift has more of them: go on, or start anew. */
  private start(guest: boolean): HTMLElement {
    const g = this.g;
    const p = g.pick;
    const run = p.mode === 'zombies' && !g.session ? g.savedOn(p.mapId) : null;
    return h(
      'div',
      { class: 'start' },
      guest
        ? h('button', { class: 'cta', onclick: () => this.go('room') }, t('waiting'))
        : run
          ? h(
              'button',
              { class: 'cta more', onclick: () => g.continueRun() },
              t('n_continue', { n: run.round }),
              h('small', null, savedLine(run))
            )
          : h('button', { class: 'cta', onclick: () => g.play() }, t('play')),
      h(
        'div',
        { class: 'ways' },
        run && h('button', { class: 'btn', onclick: () => g.newRun() }, t('n_new')),
        p.mode === 'parcours' && !g.session
          ? h('button', { class: 'link', onclick: () => g.dailyRun() }, t('daily_run'))
          : h('button', { class: g.settings.tutorialDone || run ? 'link' : 'btn lead', onclick: () => g.tutorial() }, t('training')),
        !g.session && h('button', { class: 'link', onclick: () => g.range() }, t('m_range')),
        h('button', { class: 'link', onclick: () => g.editor() }, t('editor'))
      )
    );
  }

  private workshop(): HTMLElement {
    return workshop(this.g, (b) => {
      const top = this.body.querySelector('.forge')?.scrollTop ?? 0;
      this.render();
      this.body.querySelector('.forge')!.scrollTop = top;
      const e = this.body.querySelector<HTMLElement>(`[data-branch="${b}"]`);
      e?.focus({ preventScroll: true });
      e?.animate([{ backgroundColor: '#ffc21a', color: '#14202b' }, {}], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
  }

  // ---- profile ----------------------------------------------------------------

  private profile(): HTMLElement {
    const P = this.g.progress;
    const l = levelOf(P.xp);
    const T = P.totals;
    const best = Object.entries(P.maps).filter(([k]) => k !== 'academy' && k !== 'range');
    const hist = [...P.history].reverse().slice(0, 7);
    const used = (Object.entries(P.mastery) as [WeaponId, number][])
      .filter(([id, n]) => n > 0 && id in WEAPON_DEFS)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const card = (title: string, ...kids: (Node | false)[]) => h('section', { class: 'card' }, h('h2', null, title), ...kids);
    const wide = (title: string, body: Node) => h('section', { class: 'card wide' }, h('h2', null, title), body);
    return h(
      'div',
      { class: 'profile scroll' },
      h(
        'section',
        { class: 'rank' },
        h('div', { class: 'lvl num' }, String(l.level)),
        h(
          'div',
          null,
          h('h1', null, this.g.settings.playerName),
          h('div', { class: 'meter', style: `--v:${l.into / l.need}` }),
          h(
            'p',
            { class: 'num' },
            h('span', null, `${fmt(l.into)} / ${fmt(l.need)}`),
            h('span', null, t('xp_left', { n: fmt(l.need - l.into) }))
          )
        )
      ),
      h(
        'section',
        { class: 'tiles num', 'aria-label': t('totals') },
        h('h2', null, t('totals')),
        ...(
          [
            ['s_kills', fmt(T.kills)],
            ['s_kd', fmt(T.kills / Math.max(1, T.deaths), 2)],
            ['s_acc', `${fmt((T.hits / Math.max(1, T.shots)) * 100)} %`],
            ['s_heads', fmt(T.heads)],
            ['s_wins', `${fmt(T.wins)}/${fmt(T.matches)}`],
            ['s_streak', fmt(T.bestStreak)],
            ['s_speed', `${fmt(T.topSpeed)} km/h`],
            ['s_time', `${fmt(T.seconds / 3600, 1)} h`],
          ] as const
        ).map(([k, v]) => h('div', null, h('b', null, v), h('span', null, t(k))))
      ),
      card(
        P.series > 0 ? `${t('daily')}, ${t(P.series > 1 ? 'series' : 'series_one', { n: P.series })}` : t('daily'),
        ...P.daily.map(goalRow)
      ),
      card(t('weekly'), ...P.weekly.map(goalRow)),
      used.length > 0 &&
        card(
          t('most_used'),
          ...used.map(([id, n]) =>
            h('div', { class: 'usedgun' }, gunPicture(id, P.skins[id]), h('b', null, gunName(id)), h('span', { class: 'num' }, fmt(n)))
          )
        ),
      wide(
        t('history'),
        hist.length
          ? table(
              ['', t('s_kills'), t('s_deaths'), t('s_acc')],
              hist.map((m) => ({
                name: `${tx(`m_${m.mode}`)}, ${tx(`map_${m.map}`)}`,
                me: m.won,
                cells: [m.kills, m.deaths, `${fmt(m.acc * 100)} %`],
              }))
            )
          : h('p', { class: 'muted' }, t('no_history'))
      ),
      best.length > 0 &&
        wide(
          t('bests'),
          table(
            ['', t('m_parcours'), t('m_zombies'), t('s_kills')],
            best.map(([k, v]) => ({
              name: tx(`map_${k}`),
              me: false,
              cells: [v!.parcours === null ? '–' : lap(v!.parcours), v!.round ? t('b_round', { n: v!.round }) : '–', v!.kills || '–'],
            }))
          )
        )
    );
  }

  // ---- settings ----------------------------------------------------------------

  public settings_(inGame = false): HTMLElement {
    const S = this.g.settings;
    const save = () => this.g.changed('settings');
    type NumKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings];
    type BoolKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
    const slider = (
      k: NumKey,
      label: string,
      a: number,
      b: number,
      step: number,
      show: (v: number) => string,
      note?: (v: number) => string
    ) => {
      const out = h('output', null, show(S[k]));
      const small = note && h('small', null, note(S[k]));
      const i = h('input', { type: 'range', min: a, max: b, step, value: S[k], 'aria-label': label, style: `--p:${(S[k] - a) / (b - a)}` });
      i.addEventListener('input', () => {
        S[k] = Number(i.value);
        i.style.setProperty('--p', String((S[k] - a) / (b - a)));
        out.textContent = show(S[k]);
        if (small) small.textContent = note!(S[k]);
        save();
      });
      return h('div', { class: 'row' }, h('div', null, label, small), h('div', { class: 'r' }, i, out));
    };
    const flip = (k: BoolKey, label: string, after?: () => void) => {
      const b = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(S[k]), 'aria-label': label });
      b.addEventListener('click', () => {
        S[k] = !S[k];
        b.setAttribute('aria-checked', String(S[k]));
        this.g.sound('click');
        save();
        after?.();
      });
      return h('div', { class: 'row' }, label, b);
    };
    const choice = <T extends string>(label: string, items: readonly T[], now: () => T, name: (v: T) => string, set: (v: T) => void) =>
      h(
        'div',
        { class: 'row' },
        label,
        this.radio(
          'pick',
          label,
          items,
          now,
          (v) => [name(v)],
          (v) => {
            set(v);
            save();
          }
        )
      );
    const x2 = (v: number) => fmt(v, 2);
    const pct = (v: number) => `${Math.round(v * 100)} %`;
    const redraw = () => (inGame ? undefined : this.render());
    const pages = {
      controls: () => [
        slider('sensitivity', t('set_sens'), 0.1, 4, 0.01, x2, (v) => t('set_cm', { n: fmt((360 / (v * 0.126) / 800) * 2.54, 1) })),
        slider('adsSensitivity', t('set_ads'), 0.1, 2, 0.01, x2),
        slider('scopeSensitivity', t('set_scope'), 0.1, 2, 0.01, x2),
        flip('invertY', t('set_invert')),
        flip('adsToggle', t('set_adsToggle')),
        flip('sprintToggle', t('set_sprintToggle')),
        flip('autoTacSprint', t('set_auto')),
        slider('padSensitivity', t('set_pad'), 0.2, 3, 0.05, x2),
        flip('aimAssist', t('set_aim')),
        this.keys(),
      ],
      video: () => [
        h('h2', null, t('set_perf')),
        choice(
          t('set_quality'),
          ['auto', 'low', 'medium', 'high', 'ultra'] as const,
          () => S.quality,
          (v) => (v === 'auto' ? t('q_auto') : tx(`q_${v}`)),
          (v) => (S.quality = v)
        ),
        flip('dynamicRes', t('set_dynamic')),
        choice(
          t('set_target'),
          ['0', '60', '120', '144', '240'] as const,
          () => String(S.targetFps) as '0',
          (v) => (v === '0' ? t('target_screen') : v),
          (v) => (S.targetFps = Number(v))
        ),
        flip('showFps', t('set_fps')),
        h('h2', null, t('set_view')),
        slider('fov', t('set_fov'), 70, 120, 1, (v) => `${v}°`),
        flip('speedFov', t('set_speedfov')),
        flip('adsZoom', t('set_zoom')),
      ],
      audio: () => [
        slider('volMaster', t('vol_master'), 0, 1, 0.01, pct),
        slider('volSfx', t('vol_sfx'), 0, 1, 0.01, pct),
        slider('volMusic', t('vol_music'), 0, 1, 0.01, pct),
        slider('volUi', t('vol_ui'), 0, 1, 0.01, pct),
        slider('volAmbience', t('vol_ambience'), 0, 1, 0.01, pct),
        flip('mono', t('set_mono')),
        flip('subtitles', t('set_subs')),
      ],
      game: () => {
        const n = h('input', {
          class: 'field',
          maxlength: 16,
          value: S.playerName,
          'aria-label': t('set_name'),
          autocomplete: 'off',
          spellcheck: 'false',
        });
        n.addEventListener('change', () => {
          n.value = S.playerName = cleanName(n.value, S.playerName);
          save();
          redraw();
        });
        // On the three grounds it has to stand out from: wall, sky, shade
        const crosses = [0, 1, 2].map(() => crossParts());
        const sample = h('div', { class: 'crosses', 'aria-hidden': 'true' }, ...crosses.map((c) => h('div', null, c)));
        const aim = () => crosses.forEach((c) => (c.className = `cross ${S.crosshair} c-${S.crossColor}`));
        aim();
        return [
          h('div', { class: 'row' }, t('set_name'), n),
          choice(
            t('set_lang'),
            ['en', 'de'] as const,
            () => S.lang,
            (v) => ({ de: 'Deutsch', en: 'English' })[v],
            (v) => {
              S.lang = v;
              setLang(v);
              queueMicrotask(redraw);
            }
          ),
          choice(
            t('set_cross'),
            ['dynamic', 'static', 'dot'] as const,
            () => S.crosshair,
            (v) => tx(`c_${v}`),
            (v) => {
              S.crosshair = v;
              aim();
            }
          ),
          choice(
            t('set_crossColor'),
            ['white', 'yellow', 'green', 'cyan', 'pink'] as const,
            () => S.crossColor,
            (v) => tx(`cc_${v}`),
            (v) => {
              S.crossColor = v;
              aim();
            }
          ),
          sample,
          flip('marketShut', t('set_market')),
          flip('killcam', t('set_killcam')),
          flip('hitStop', t('set_hitstop')),
          h(
            'div',
            { class: 'row' },
            h('div', null, t('credits'), h('small', null, `Three.js, PeerJS, Archivo (Omnibus-Type). ${t('map_data')}`))
          ),
        ];
      },
      access: () => [
        choice(
          t('set_colors'),
          ['default', 'deuter', 'protan', 'tritan'] as const,
          () => S.colorMode,
          (v) => tx(`cb_${v}`),
          (v) => (S.colorMode = v)
        ),
        flip('highContrast', t('set_contrast')),
        flip('reducedMotion', t('set_motion')),
        slider('hudScale', t('set_hud'), 0.7, 1.5, 0.05, pct),
        slider('cameraTilt', t('set_tilt'), 0, 1.5, 0.05, pct),
        slider('shake', t('set_shake'), 0, 1, 0.05, pct),
        flip('subtitles', t('set_subs')),
        flip('mono', t('set_mono')),
      ],
    };
    const rows = h('div', { class: 'rows scroll', role: 'tabpanel' });
    const tabs = h('div', { class: 'tabs', role: 'tablist' });
    const draw = () => {
      fill(
        tabs,
        ...(Object.keys(pages) as (keyof typeof pages)[]).map((k) =>
          h(
            'button',
            {
              role: 'tab',
              'aria-selected': String(k === this.tab),
              onclick: () => {
                this.tab = k;
                this.g.sound('click');
                draw();
              },
            },
            tx(`tab_${k}`)
          )
        )
      );
      fill(rows, ...pages[this.tab]());
    };
    draw();
    return h('div', { class: 'sets' }, tabs, rows);
  }
  private keys(): HTMLElement {
    const B = this.g.settings.bindings;
    const box = h('div', { class: 'keys' });
    const all = Object.keys(DEFAULT_BINDINGS) as Action[];
    const draw = () => {
      const clash = (a: Action) =>
        all.find((o) => o !== a && B[o].some((c) => !c.startsWith('Pad') && B[a].includes(c)) && !(a === 'use' || o === 'use'));
      fill(
        box,
        h(
          'div',
          { class: 'keyhead' },
          h('h2', null, t('set_keys')),
          h(
            'button',
            {
              class: 'link',
              onclick: () => {
                Object.assign(B, structuredClone(DEFAULT_BINDINGS));
                this.g.changed('settings');
                draw();
              },
            },
            t('reset')
          )
        ),
        ...all.map((a) => {
          const other = clash(a);
          const b = h(
            'button',
            { class: `bind${other ? ' clash' : ''}` },
            B[a]
              .filter((c) => !c.startsWith('Pad'))
              .map(keyName)
              .join(', ') || '–'
          );
          b.addEventListener('click', () => {
            b.textContent = t('press_key');
            b.classList.add('wait');
            this.g.capture((code) => {
              B[a] = [code, ...B[a].filter((c) => c.startsWith('Pad') !== code.startsWith('Pad'))];
              this.g.changed('settings');
              draw();
            });
          });
          return h(
            'div',
            { class: 'row' },
            h('div', null, tx(`k_${a}`), other && h('small', null, t('key_conflict', { name: tx(`k_${other}`) }))),
            b
          );
        })
      );
    };
    draw();
    return box;
  }

  // ---- room ----------------------------------------------------------------

  private room(): HTMLElement {
    const s = this.g.session;
    if (!s) {
      const code = h('input', {
        class: 'field codefield',
        placeholder: t('room_code'),
        'aria-label': t('room_code'),
        maxlength: 9,
        autocomplete: 'off',
        spellcheck: 'false',
      });
      const join = () => cleanCode(code.value).length === 8 && this.g.joinRoom(cleanCode(code.value));
      code.addEventListener('keydown', (e) => e.key === 'Enter' && join());
      const P = this.g.pick;
      return h(
        'div',
        { class: 'meet scroll' },
        h('div', { class: 'stack' }, h('h1', null, t('together')), h('p', null, t('room_intro'))),
        h(
          'section',
          { class: 'door', style: P.mapId === 'custom' ? '' : `--pic:url("${new URL(thumb(P.mapId), document.baseURI).href}")` },
          h('h2', null, t('room_new')),
          h('p', null, t('room_host')),
          h('p', { class: 'pickline' }, `${tx(`m_${P.mode}`)}, ${tx(`map_${P.mapId}`)}`),
          h('button', { class: 'cta', onclick: () => this.g.createRoom() }, t('room_new'))
        ),
        h(
          'section',
          { class: 'door' },
          h('h2', null, t('room_join')),
          h('p', null, t('room_guest')),
          code,
          h('button', { class: 'cta quiet', onclick: join }, t('room_join'))
        ),
        h('p', { class: 'muted' }, t('room_note'))
      );
    }
    const me = s.members.find((m) => m.id === s.id);
    const waiting = !s.hostId;
    const err = s.error && tx(`e_${s.error}`);
    const copy = h('button', { class: 'btn' }, t('room_invite'));
    copy.addEventListener('click', () => {
      void navigator.clipboard?.writeText(this.g.invite()).then(() => {
        copy.textContent = t('copied');
        setTimeout(() => (copy.textContent = t('room_invite')), 1600);
      });
    });
    const seats = [0, 1, 2, 3].map((i) => {
      const m = s.members[i];
      if (!m) return h('div', { class: 'seat free' }, t('free_slot'));
      const line = m.id === s.id ? '' : `${m.link ? tx(`l_${m.link}`) : ''}${m.ping ? `, ${m.ping} ms` : ''}`;
      return h(
        'div',
        { class: 'seat' },
        h('div', null, m.name, line && h('small', { style: 'display:block' }, line)),
        h(
          'span',
          { class: m.ready || m.id === s.hostId ? 'ok' : 'muted' },
          m.id === s.hostId ? t('host') : m.ready ? t('ready') : t('not_ready')
        ),
        m.id === s.id
          ? h('span', null)
          : h(
              'span',
              { style: 'display:flex;gap:14px' },
              h(
                'button',
                {
                  class: 'link',
                  onclick: () => {
                    if (s.muted.has(m.id)) s.muted.delete(m.id);
                    else s.muted.add(m.id);
                    this.render();
                  },
                },
                s.muted.has(m.id) ? t('unmute') : t('mute')
              ),
              s.isHost && h('button', { class: 'link', onclick: () => s.kick(m.id) }, t('kick'))
            )
      );
    });
    const code = this.g.invite().split('room=')[1] ?? '';
    const c = s.cfg;
    return h(
      'div',
      { class: 'room' },
      h(
        'div',
        { class: 'stack' },
        h('p', { class: 'muted', style: 'font-weight:600' }, t('room_code')),
        h('div', { class: 'code num' }, `${code.slice(0, 4)} ${code.slice(4)}`),
        h(
          'div',
          { style: 'display:flex;gap:10px' },
          copy,
          h('button', { class: 'btn', onclick: () => this.g.leaveRoom() }, t('room_leave'))
        ),
        err && h('p', { role: 'alert', style: 'color:#ff8a68;font-weight:700' }, err),
        h('div', { class: 'seats' }, ...seats)
      ),
      h(
        'div',
        { class: 'stack plan' },
        h(
          'div',
          { class: 'scene', style: c.mapId === 'custom' ? '' : `--pic:url("${new URL(thumb(c.mapId), document.baseURI).href}")` },
          h('h2', null, tx(`map_${c.mapId}`)),
          h('p', null, tx(`m_${c.mode}`))
        ),
        s.isHost ? this.rules() : h('p', { class: 'muted' }, rulesLine(c)),
        s.isHost && h('button', { class: 'btn', onclick: () => this.go('home') }, t('room_change')),
        s.isHost
          ? h('button', { class: 'cta', onclick: () => this.g.play() }, t('start'))
          : waiting
            ? h('button', { class: 'cta', disabled: true }, t('connecting'))
            : h('button', { class: 'cta', onclick: () => s.setReady(!me?.ready) }, me?.ready ? t('not_ready') : t('ready'))
      )
    );
  }
}
