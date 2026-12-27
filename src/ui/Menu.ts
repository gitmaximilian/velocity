import type { Action } from '../core/InputManager';
import { DEFAULT_BINDINGS } from '../core/InputManager';
import { camoTier, CAMO_STEPS, goalDef, levelOf } from '../core/Progression';
import { classOf, cleanName, partsOf, type Goal, type Loadout, type Progress, type Settings } from '../core/Storage';
import type { Difficulty, MapId, MatchConfig, ModeId, TimeOfDay, WeaponAttachments, WeaponId } from '../core/types';
import { fmt, lap, setLang, t, tx } from '../i18n';
import { PLAYABLE } from '../maps';
import type { Session } from '../net/Session';
import { cleanCode } from '../net/Transport';
import { ATTACHMENTS, SLOTS } from '../weapons/AttachmentDefs';
import { computeStats, ratings, timeToKill } from '../weapons/Gunsmith';
import { buildPreset, WEAPON_DEFS, WEAPON_ORDER, type PresetKey, type WeaponClass } from '../weapons/WeaponDefs';
import { fill, h } from './dom';
import { table } from './Hud';
import { keyName } from './keys';

export type Screen = 'home' | 'loadout' | 'profile' | 'settings' | 'room';
export interface MenuHost {
  settings: Settings;
  loadout: Loadout;
  progress: Progress;
  session: Session | null;
  pick: MatchConfig;
  hasCustom: boolean;
  changed(what: 'settings' | 'loadout' | 'pick'): void;
  play(): void;
  tutorial(): void;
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
export const MODES: ModeId[] = ['ffa', 'tdm', 'domination', 'elimination', 'gunladder', 'duel', 'zombies', 'parcours'];
const CLASSES: WeaponClass[] = ['ar', 'smg', 'shotgun', 'lmg', 'dmr', 'sniper', 'pistol'];
const CAMO_COLOR = ['#8a939b', '#5a7382', '#2a2d31', '#ff4b1f', '#d9a83a'];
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

export class Menu {
  public readonly el: HTMLElement;
  public screen: Screen = 'home';
  /** Loadout during a match: only a way back, no other pages. */
  public inGame = false;
  private body = h('main', { style: 'display:contents' });
  private nav = h('nav', null);
  private who = h('div', { class: 'who' });
  public gun: WeaponId;
  private tab: 'controls' | 'video' | 'audio' | 'game' | 'access' = 'controls';
  private hoverPart: Partial<WeaponAttachments> | null = null;

  constructor(
    root: HTMLElement,
    private g: MenuHost
  ) {
    this.gun = classOf(g.loadout).primary;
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
      ['loadout', t('loadout')],
      ['profile', t('profile')],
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
    fill(this.who, h('span', null, this.g.settings.playerName), h('b', null, t('level', { n: l.level })));
    this.el.classList.toggle('solid', this.screen !== 'home' && this.screen !== 'loadout');
    this.el.classList.toggle('gear', this.screen === 'loadout');
    const make = {
      home: () => this.home(),
      loadout: () => this.armoury(),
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
    const about = h('p', { class: 'about' });
    const extra = h('div', { class: 'stack', style: 'gap:8px' });
    const maps: MapId[] = g.hasCustom ? [...PLAYABLE, 'custom'] : [...PLAYABLE];
    const say = () => {
      fill(about, h('b', null, tx(`map_${p.mapId}`)), h('span', null, `${tx(`mapd_${p.mapId}`)}. ${tx(`md_${p.mode}`)}`));
      const solo = p.mode === 'parcours';
      fill(
        extra,
        !solo &&
          this.radio<Difficulty>(
            'pick',
            t('difficulty'),
            ['recruit', 'mercenary', 'veteran'],
            () => p.difficulty,
            (v) => [tx(`d_${v}`)],
            (v) => {
              p.difficulty = v;
              g.changed('pick');
            },
            { disabled: guest }
          ),
        this.radio<TimeOfDay>(
          'pick',
          t('time'),
          ['day', 'dusk', 'night'],
          () => p.time,
          (v) => [tx(`t_${v}`)],
          (v) => {
            p.time = v;
            g.changed('pick');
          },
          { disabled: guest }
        ),
        solo && !g.session && h('button', { class: 'btn', onclick: () => g.dailyRun() }, t('daily_run'))
      );
    };
    say();
    const modes = this.radio<ModeId>(
      'modes',
      t('play'),
      MODES,
      () => p.mode,
      (v) => [tx(`m_${v}`)],
      (v) => {
        p.mode = v;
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
      { style: (v) => (v === 'custom' ? undefined : `background-image:url(${thumb(v)})`), disabled: guest }
    );
    return h(
      'div',
      { class: 'home' },
      modes,
      strip,
      h(
        'div',
        { class: 'go' },
        about,
        extra,
        guest
          ? h('button', { class: 'cta', onclick: () => this.go('room') }, t('waiting'))
          : h('button', { class: 'cta', onclick: () => g.play() }, t('play')),
        h(
          'div',
          { style: 'display:flex;justify-content:space-between' },
          h('button', { class: g.settings.tutorialDone ? 'link' : 'btn lead', onclick: () => g.tutorial() }, t('training')),
          h('button', { class: 'link', onclick: () => g.editor() }, t('editor'))
        )
      )
    );
  }

  // ---- loadout ----------------------------------------------------------------

  private armoury(): HTMLElement {
    const { progress: P } = this.g;
    const L = classOf(this.g.loadout);
    const id = this.gun;
    const def = WEAPON_DEFS[id];
    const att = partsOf(L, id);
    const list = h(
      'div',
      { class: 'guns scroll' },
      ...CLASSES.map((c) =>
        h(
          'section',
          null,
          h('h2', null, tx(`w_${c}`)),
          ...WEAPON_ORDER.filter((w) => WEAPON_DEFS[w].weaponClass === c).map((w) =>
            h(
              'button',
              {
                'aria-checked': String(w === id),
                role: 'radio',
                onclick: () => {
                  this.gun = w;
                  this.g.sound('click');
                  if (WEAPON_DEFS[w].slot === 'primary') L.primary = w;
                  else L.secondary = w;
                  this.g.changed('loadout');
                  this.keepScroll('.guns', () => this.render());
                },
              },
              h('span', null, WEAPON_DEFS[w].name.split(' ')[1]),
              w === L.primary ? h('small', null, '1') : w === L.secondary ? h('small', null, '2') : null
            )
          )
        )
      )
    );
    const kills = P.mastery[id] ?? 0;
    const camo = P.camo[id] ?? 0;
    const max = camoTier(kills);
    const finish = h(
      'div',
      null,
      h(
        'p',
        { class: 'muted', style: 'font-weight:600;margin-bottom:6px' },
        `${tx(`camo_${camo}`)}, ${t('kills_with', { n: fmt(kills) })}`
      ),
      h(
        'div',
        { class: 'finish', role: 'radiogroup', 'aria-label': t('camo') },
        ...CAMO_COLOR.map((c, i) =>
          h('button', {
            role: 'radio',
            'aria-checked': String(i === camo),
            disabled: i > max,
            style: `--c:${c}`,
            title: i > max ? `${tx(`camo_${i}`)}, ${t('camo_need', { n: CAMO_STEPS[i - 1] })}` : tx(`camo_${i}`),
            'aria-label': tx(`camo_${i}`),
            onclick: () => {
              P.camo[id] = i;
              this.g.changed('loadout');
              this.render();
            },
          })
        )
      )
    );
    const bars = h('div', { class: 'bars' });
    const facts = h('div', { class: 'facts num' });
    const draw = () => {
      const a = ratings(computeStats(id, att));
      const s = computeStats(id, { ...att, ...this.hoverPart });
      const b = ratings(s);
      fill(
        bars,
        ...(Object.keys(a) as (keyof typeof a)[]).flatMap((k) => [
          h('span', null, tx(`r_${k}`)),
          h('i', { class: b[k] > a[k] ? 'up' : '', style: `--v:${b[k] / 100};--o:${a[k] / 100}` }),
        ])
      );
      const ttk = timeToKill(s, 15) * 1000;
      fill(
        facts,
        ...[
          [t('ttk'), `${fmt(ttk)} ms`],
          [t('magazine'), String(s.magSize)],
          [t('ads_time'), `${fmt(s.adsMs)} ms`],
          [t('reload_time'), `${fmt(s.reloadSec, 1)} s`],
        ].flatMap(([x, y]) => [h('span', null, x), h('b', null, y)])
      );
    };
    draw();
    const set = (a: WeaponAttachments) => {
      L.book[id] = a;
      this.hoverPart = null;
      this.g.sound('click');
      this.g.changed('loadout');
      this.keepScroll('.parts', () => this.render());
    };
    const parts = h(
      'div',
      { class: 'parts scroll' },
      h('h1', null, def.name.split(' ')[1]),
      bars,
      facts,
      ...SLOTS.map((slot) =>
        h(
          'div',
          { class: 'part' },
          h('h3', null, tx(`slot_${slot}`)),
          h(
            'div',
            { role: 'radiogroup', 'aria-label': tx(`slot_${slot}`) },
            ...Object.keys(ATTACHMENTS[slot])
              .filter((v) => def.slot === 'primary' || slot !== 'underbarrel' || v === 'none' || v === 'laser')
              .map((v) =>
                h(
                  'button',
                  {
                    role: 'radio',
                    'aria-checked': String(att[slot] === v),
                    onpointerenter: () => {
                      this.hoverPart = { [slot]: v };
                      draw();
                    },
                    onpointerleave: () => {
                      this.hoverPart = null;
                      draw();
                    },
                    onclick: () => set({ ...att, [slot]: v } as WeaponAttachments),
                  },
                  tx(`a_${v}`)
                )
              )
          )
        )
      ),
      h(
        'div',
        { class: 'part' },
        h('h3', null, t('presets')),
        h(
          'div',
          null,
          ...(['rush', 'precision', 'quiet'] as PresetKey[]).map((k) =>
            h(
              'button',
              {
                onclick: () => {
                  const a = buildPreset(k, id);
                  if (def.slot === 'secondary' && a.underbarrel !== 'laser') a.underbarrel = 'none';
                  set(a);
                },
              },
              tx(`p_${k}`)
            )
          )
        )
      )
    );
    return h('div', { class: 'armoury' }, list, h('div', { class: 'bench' }, h('span', null), finish), parts);
  }
  private keepScroll(sel: string, fn: () => void): void {
    const y = this.el.querySelector(sel)?.scrollTop ?? 0;
    fn();
    const e = this.el.querySelector(sel);
    if (e) e.scrollTop = y;
  }

  // ---- profile ----------------------------------------------------------------

  private profile(): HTMLElement {
    const P = this.g.progress;
    const l = levelOf(P.xp);
    const T = P.totals;
    const goal = (x: Goal) =>
      h(
        'div',
        { class: `goal${x.done ? ' done' : ''}` },
        h('span', null, tx(`g_${x.id}`, { n: x.need })),
        h('span', { class: 'num' }, x.done ? `+${goalDef(x.id)?.xp ?? 0}` : `${x.n}/${x.need}`),
        h('div', { class: 'meter', style: `--v:${x.n / x.need}` })
      );
    const best = Object.entries(P.maps).filter(([k]) => k !== 'academy');
    const hist = [...P.history].reverse().slice(0, 8);
    return h(
      'div',
      { class: 'profile scroll' },
      h(
        'section',
        null,
        h('div', { class: 'lvl num' }, String(l.level)),
        h('div', { class: 'meter', style: `--v:${l.into / l.need}` }),
        h('p', { class: 'muted' }, t('xp_left', { n: fmt(l.need - l.into) }))
      ),
      h(
        'section',
        null,
        h('h2', null, t('daily')),
        ...P.daily.map(goal),
        h('h2', { style: 'margin-top:10px' }, t('weekly')),
        ...P.weekly.map(goal)
      ),
      h(
        'section',
        null,
        h('h2', null, t('totals')),
        h(
          'div',
          { class: 'facts num', style: 'font-size:17px' },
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
          ).flatMap(([k, v]) => [h('span', null, t(k)), h('b', null, v)])
        )
      ),
      h(
        'section',
        null,
        h('h2', null, t('history')),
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
        h(
          'section',
          null,
          h('h2', null, t('bests')),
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
        choice(
          t('set_quality'),
          ['auto', 'low', 'medium', 'high', 'ultra'] as const,
          () => S.quality,
          (v) => (v === 'auto' ? 'Auto' : tx(`q_${v}`)),
          (v) => (S.quality = v)
        ),
        flip('dynamicRes', t('set_dynamic')),
        slider('fov', t('set_fov'), 70, 120, 1, (v) => `${v}°`),
        flip('speedFov', t('set_speedfov')),
        flip('adsZoom', t('set_zoom')),
        flip('showFps', t('set_fps')),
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
            (v) => (S.crosshair = v)
          ),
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
    const box = h('div', { style: 'padding-top:22px' });
    const all = Object.keys(DEFAULT_BINDINGS) as Action[];
    const draw = () => {
      const clash = (a: Action) =>
        all.find((o) => o !== a && B[o].some((c) => !c.startsWith('Pad') && B[a].includes(c)) && !(a === 'use' || o === 'use'));
      fill(
        box,
        h(
          'div',
          { style: 'display:flex;justify-content:space-between;align-items:baseline' },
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
        class: 'field',
        placeholder: t('room_code'),
        'aria-label': t('room_code'),
        maxlength: 9,
        autocomplete: 'off',
        spellcheck: 'false',
        style: 'text-transform:uppercase;font-size:22px',
      });
      const join = () => cleanCode(code.value).length === 8 && this.g.joinRoom(cleanCode(code.value));
      code.addEventListener('keydown', (e) => e.key === 'Enter' && join());
      return h(
        'div',
        { class: 'room' },
        h(
          'div',
          { class: 'stack' },
          h('h1', null, t('together')),
          h('p', { style: 'font-size:18px' }, t('room_intro')),
          h('p', { class: 'muted', style: 'max-width:56ch' }, t('room_note'))
        ),
        h(
          'div',
          { class: 'stack' },
          h('button', { class: 'cta', onclick: () => this.g.createRoom() }, t('room_new')),
          h('div', { style: 'height:12px' }),
          code,
          h('button', { class: 'btn lead', onclick: join }, t('room_join'))
        )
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
        { class: 'stack' },
        h('div', { style: `aspect-ratio:16/9;background:var(--tarmac-2) center/cover url(${c.mapId === 'custom' ? '' : thumb(c.mapId)})` }),
        h('h2', null, `${tx(`m_${c.mode}`)}, ${tx(`map_${c.mapId}`)}`),
        s.isHost && h('button', { class: 'btn', onclick: () => this.go('home') }, t('back')),
        s.isHost
          ? h('button', { class: 'cta', onclick: () => this.g.play() }, t('start'))
          : waiting
            ? h('button', { class: 'cta', disabled: true }, t('connecting'))
            : h('button', { class: 'cta', onclick: () => s.setReady(!me?.ready) }, me?.ready ? t('not_ready') : t('ready'))
      )
    );
  }
}
