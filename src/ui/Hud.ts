import type { Settings } from '../core/Storage';
import { Crosshair, type AimFrame } from './Crosshair';
import type { LethalId, StreakId, TacticalId, WeaponId } from '../core/types';
import { clock, fmt, lap, t, tx } from '../i18n';
import type { GoodId } from '../modes/goods';
import type { ModeState } from '../sim/events';
import type { RangeSheet } from '../modes/range';
import { STREAK_COST } from '../weapons/Kit';
import { fill, h, Int, svg, toggle, Txt, Var } from './dom';
import { causeMark, equipmentIcon, goodIcon, gunName, isGun, nightIcon, setGunShape, sign, streakIcon, traitIcon } from './icons';
import { cash, levelMark } from './Market';
import { Radar, type Blip } from './Radar';

export interface HudStreak {
  id: StreakId;
  k: number;
  n: number;
  key: string;
}
export interface HudFrame {
  hp: number;
  maxHp: number;
  lethal: { id: LethalId; n: number };
  tactical: { id: TacticalId; n: number };
  /** `k` is the way to the next one in 0..1, `n` how many wait. */
  streaks: HudStreak[];
  /** Points since the last death. */
  run: number;
  weapon: WeaponId;
  other: WeaponId | null;
  /** Blinded by a flash, 0..1. */
  blind: number;
  jammed: boolean;
  evade: number;
  pulse: number;
  knife: boolean;
  mag: number;
  cap: number;
  reserve: number;
  /** Way through the reload in 0..1, left out while the gun is ready. */
  reload?: number;
  gun: string;
  tier: number;
  kmh: number;
  aim: AimFrame;
  /** Speed won by strafing, metres per second each second. */
  strafe: number;
  points: number | null;
  fps: number | null;
}
export interface FeedHow {
  w: string;
  label: string;
  head: boolean;
  wall: boolean;
}
export interface Mark {
  id: string;
  cls: 'z' | 'mate' | 'foe' | 'ping' | 'down' | 'dmg' | 'dmg head';
  text: string;
  x: number;
  y: number;
  color?: string;
  alpha?: number;
}
export interface ScoreLine {
  a: number | string;
  b: number | string;
  ka: number;
  kb: number;
  sub?: string;
  zones?: { label: string; v: number; color: string; fill: string }[];
}
export interface Prompt {
  key: string;
  label: string;
  cost?: number;
  poor?: boolean;
  hold?: boolean;
  k: number;
  /** Shown instead of a price, when there is nothing to buy here. */
  note?: string;
  /** Said below, next to a key that works. */
  hint?: string;
  /** Colour of the machine it belongs to. */
  color?: string;
}
/** Everything the night shift shows besides health and ammunition. */
export interface NightHud {
  round: number;
  /** Which shift this is, counted from 1. */
  shift: number;
  left: string;
  /** Names of the rules that only count this round. */
  rules: string[];
  /** Whether the market is open, and its key. */
  market: { open: boolean; key: string };
  /** The break: seconds, the key for "ready", and who has pressed it. Keys are empty on a phone. */
  rest: { t: number; key: string; me: boolean; n: number; of: number } | null;
  contract: { name: string; k: number; need: number; count: boolean; prize: number; state: '' | 'done' | 'failed' } | null;
  effects: { id: 'double' | 'instakill'; k: number; t: number }[];
  perks: { id: GoodId; level: number; max: number }[];
  armour: number;
  kits: number;
  mates: { name: string; points: number; state: '' | 'down' | 'gone' }[];
  /** Up to two bosses with the health they have left, 0..1. */
  bosses: { name: string; k: number }[];
  /** The helicopter waits: leave, or stay for shift number `shift` with `pay` percent more. */
  choice: { shift: number; pay: number; k: number; key: string; rest: boolean } | null;
  /** What is special about the zombie in the crosshair. */
  aimed: string[];
  /** The three feathers a bow still wants. `left`: seconds until the first small bell falls silent. */
  feathers: { name: string; k: number; need: number; done: boolean; left: number }[];
  /** A short line for new players. `{key}` in the text is where the key goes, `sign` its button on a phone, where `key` is empty. */
  hint: { text: string; key: string; sign: 'use' | 'market' } | null;
}
export interface BoardRow {
  name: string;
  me: boolean;
  cells: (string | number)[];
  side?: 'a' | 'b';
}

const EVENT_TIME = 1.9;
const CALL_TIME = 2.6;
const FPS_EVERY = 0.25;
const ARC = ['rim', 'line'].map((c) => `<path class="${c}" d="M-22.7-44.6A50 50 0 0 1 22.7-44.6"/>`).join('');
const b = (cls = 'num') => h('b', { class: cls });
const div = (cls: string) => h('div', { class: cls });
const span = (cls?: string) => h('span', { class: cls });
const blades = (cls: string, n: number) => h('div', { class: cls }, ...Array.from({ length: n }, () => h('i', null)));

/** One scorestreak: symbol that fills up, then name and key once it waits. */
class StreakRow {
  public readonly el = h('div', { class: 'streak' });
  private id: StreakId | null = null;
  private n = -1;
  private key = '';
  private name = span('name');
  private cap = span('keycap');
  private count = b();
  private icon = div('fillicon');
  private costEl = h('small', { class: 'num' });
  private cost = new Int(this.costEl);
  private vk = new Var(this.icon, '--k', '', 0.005);

  constructor() {
    this.el.append(this.name, this.costEl, this.cap, this.count, this.icon);
  }
  /** True when a new one has just been earned. */
  set(s: HudStreak, left: number): boolean {
    if (s.id !== this.id) {
      this.id = s.id;
      this.n = -1;
      this.name.textContent = tx(`st_${s.id}`);
      fill(this.icon, streakIcon(s.id), streakIcon(s.id));
    }
    if (s.key !== this.key) this.cap.textContent = this.key = s.key;
    this.vk.set(s.n > 0 ? 1 : s.k);
    this.cost.set(left);
    if (s.n === this.n) return false;
    const won = this.n >= 0 && s.n > this.n;
    this.n = s.n;
    this.count.textContent = s.n > 1 ? `×${s.n}` : '';
    toggle(this.el, 'ready', s.n > 0);
    return won;
  }
}

/** In-match display. Values change the page only when they really changed. */
export class Hud {
  public readonly el: HTMLElement;
  public readonly radar = new Radar();
  /** Told when a scorestreak slot changes, for the buttons on touch screens. */
  public onStreak: ((slot: number, id: StreakId, ready: boolean) => void) | null = null;

  /** Told when the market opens or a break begins, for the same buttons. */
  public onNight: ((market: boolean, rest: boolean) => void) | null = null;
  private nightKey = '';

  private hp: Int;
  private vHp: Var;
  private vital = div('vital');
  private hpBar = h('div', { class: 'ticks hpbar' }, h('i', { class: 'lost' }), h('i', null));
  private hpMax = 0;
  private evade = h('div', { class: 'kit evade' }, sign('evade'), h('i', null));
  private pulse = h('div', { class: 'kit pulse' }, sign('pulse'), h('i', null));
  private vPulse = new Var(this.pulse, '--v', '', 0.02);
  private vEvade = new Var(this.evade, '--v', '', 0.02);
  private lethal = div('kit');
  private tactical = div('kit');
  private lethalId = '';
  private tacticalId = '';
  private lethalN = b();
  private tacticalN = b();
  private nLethal = new Int(this.lethalN);
  private nTactical = new Int(this.tacticalN);
  private pts = div('points num');
  private vPts = NaN;

  private nightEl = h('div', { class: 'shift', hidden: true });
  private roundEl = b('num');
  private nightSub = new Txt(this.nightEl.appendChild(h('div', { class: 'plate' }, h('small', null), this.roundEl)).firstChild as Element);
  private nRound = new Int(this.roundEl);
  private leftEl = h('div', { class: 'left num' });
  private left = new Txt(this.leftEl);
  private ruleEl = h('div', { class: 'rule' });
  private rule = new Txt(this.ruleEl);
  private fxEls = (['double', 'instakill'] as const).map((id) => {
    const n = b();
    const el = h('div', { class: `chip ${id}`, hidden: true }, nightIcon(id), h('span', null), n, h('i', null));
    return { id, el, n: new Int(n), v: new Var(el, '--v', '', 0.01) };
  });
  private bossEls = [0, 1].map(() => {
    const name = span();
    const el = h('div', { class: 'boss', hidden: true }, name, h('div', { class: 'ticks' }, h('i', { class: 'lost' }), h('i', null)));
    return { el, name: new Txt(name), v: new Var(el, '--v', '', 0.001) };
  });
  private restEl = h('div', { class: 'rest', hidden: true });
  private restT = b('num');
  private nRest = new Int(this.restT);
  private restKey = '';
  private choiceEl = h('div', { class: 'choice', hidden: true });
  private vChoice = new Var(this.choiceEl, '--v', '', 0.005);
  private choiceKey = '';
  private contractEl = h('div', { class: 'contract', hidden: true });
  private vContract = new Var(this.contractEl, '--v', '', 0.005);
  private contractKey = '';
  private feathersEl = h('div', { class: 'feathers', hidden: true });
  private feathersKey = '';
  private armourN = b();
  private armour = h('div', { class: 'kit', hidden: true }, goodIcon('armour'), this.armourN);
  private nArmour = new Int(this.armourN);
  private revivesN = b();
  private revives = h('div', { class: 'kit', hidden: true }, goodIcon('phoenix'), this.revivesN);
  private nRevives = new Int(this.revivesN);
  private aimedEl = h('div', { class: 'aimed' });
  private aimedKey = '';
  private perksEl = div('perks');
  private perksKey = '';
  private matesEl = div('mates num');
  private matesKey = '';
  private waveEl = h('div', { class: 'wave', role: 'status' });
  private gainEl = h('span', { class: 'gain' });

  private rows = [new StreakRow(), new StreakRow(), new StreakRow()];
  private streakBox = div('streaks');
  private ready = [false, false, false];
  private callEl = h('div', { class: 'call', role: 'status' });
  private callT = 0;

  private ammo = div('ammo');
  private mag: Int;
  private res: Int;
  private magBar = h('div', { class: 'ticks magbar' }, h('i', null));
  private vMag = new Var(this.magBar, '--v');
  private cap = 0;
  private gunEl = h('i', { class: 'gunshape held' });
  private otherEl = h('i', { class: 'gunshape other' });
  private weapon: WeaponId | '' = '';
  private other: WeaponId | null | '' = '';
  private gun: Txt;
  private tier: Int;

  private spdBox = div('speed');
  private spd: Int;
  private vSpd = new Var(this.spdBox, '--k', '', 0.012);
  private cross = new Crosshair();
  private crossColor = 'white';
  private hitm = blades('hitm', 4);
  private hitAnim: Animation | null = null;
  private dirs = blades('hurtdir', 6);
  private dirN = 0;
  private dirT = [0, 0, 0, 0, 0, 0];
  private dirA = [0, 0, 0, 0, 0, 0];
  /** A quarter of a circle around the crosshair, for whoever strikes from behind. */
  private behindEl = h('div', { class: 'behind' }, svg('-50 -50 100 100', ARC));
  private vBehind = new Var(this.behindEl, '--a', 'rad', 0.01);
  private hintEl = h('div', { class: 'hint', role: 'status', hidden: true });
  private hintKey = '';
  private blind = div('blind');
  private vBlind = new Var(this.blind, 'opacity', '', 0.01);

  private score = div('score');
  private sa: Txt;
  private sb: Txt;
  private st: Txt;
  private vga: Var;
  private vgb: Var;
  private sub = div('sub');
  private zoneEls: { el: HTMLElement; v: Var; color: string; fill: string }[] = [];
  private subText: Txt;
  private lastPoint = h('div', { class: 'last', hidden: true });

  private feedEl = div('feed');
  private fpsEl = h('div', { class: 'fps num', hidden: true });
  private fps = new Int(this.fpsEl);
  private fpsT = 0;

  private events = div('events');
  private sumEl = b('sum num');
  private lines = div('lines');
  private sum = 0;
  private eventT = 0;
  private bannerEl = h('div', { class: 'banner', role: 'status' });
  private bannerT = 0;
  private bannerQ: { text: string; tone: string; sub?: string }[] = [];
  private countEl = div('count');
  private promptEl = h('div', { class: 'prompt', hidden: true });
  private promptFill = h('i', { class: 'fill' });
  private promptKey = '';
  private vPrompt = new Var(this.promptFill, '--v');

  private grabEl = h('div', { class: 'prompt grab', role: 'status', hidden: true });

  private deadEl = h('div', { class: 'dead', hidden: true });
  private deadTitle = h('b', null);
  private deadGun = div('how');
  private deadLine = h('p', { class: 'num' });
  private deadBar = h('div', { class: 'meter', hidden: true });
  private vDead = new Var(this.deadBar, '--v');
  private classEl = h('ol', { class: 'pickclass', hidden: true });
  private classKey = '';
  private killer: { name: string; how: FeedHow } | null = null;
  private deadKey = '';

  private caps = div('caps');
  private chat = div('chat');
  private marksEl = div('marks');
  private marks = new Map<string, { el: HTMLElement; text: Txt; seen: number }>();
  private markRound = 0;
  /** Blocks of the display no label may cover: radar, account, gun and round. Measured now and then. */
  private solid: DOMRect[] = [];
  private solidT = 0;
  private boardEl = h('div', { class: 'board', hidden: true });
  private runEl = h('div', { class: 'run', hidden: true });
  private rangeEl = h('div', { class: 'range', hidden: true });
  private rangeT: Txt[];
  private runT: Txt;
  private runS: Txt;
  private runD = span();
  private runDT = 0;
  private tipEl = h('div', { class: 'tip', hidden: true });
  private tipKey = '';
  private job = h('div', { class: 'job', hidden: true });
  private jobT: Txt;
  private vJob: Var;

  constructor(root: HTMLElement) {
    const [hp, mag, res, gun, tier, spd] = [b('big num'), b('big num'), span('num'), span(), h('em', null), b()];
    const [sa, sb, time] = [div('s a num'), div('s b num'), div('t num')];
    const [ga, gb] = [h('div', { class: 'g a' }, h('i', null)), h('div', { class: 'g b' }, h('i', null))];
    const subText = span();
    this.vital.append(hp, this.hpBar);
    this.ammo.append(this.magBar, mag, res);
    this.streakBox.append(...[...this.rows].reverse().map((r) => r.el));
    this.spdBox.append(h('i', null), h('div', null, spd, h('small', null, 'km/h')), h('i', null));
    this.sub.append(subText);
    this.score.append(sa, time, sb, ga, span(), gb, this.sub, this.lastPoint);
    this.events.append(this.sumEl, this.lines);
    this.deadEl.append(this.deadTitle, this.deadGun, this.deadLine, this.deadBar, this.classEl);
    this.nightEl.append(
      this.leftEl,
      this.restEl,
      this.ruleEl,
      this.choiceEl,
      h('div', { class: 'chips' }, ...this.fxEls.map((e) => e.el)),
      h('div', { class: 'bosses' }, ...this.bossEls.map((e) => e.el))
    );
    const [rt, rs, jt, jm] = [b(), span(), h('div', null), div('meter')];
    this.runEl.append(rt, rs, this.runD);
    this.job.append(jt, jm);
    const cells = (['rg_dmg', 'rg_dist', 'rg_kill', 'rg_hits', 'rg_acc'] as const).map((k) => {
      const v = b('num');
      this.rangeEl.append(h('div', null, h('small', null, t(k)), v));
      return v;
    });
    this.rangeT = cells.map((c) => new Txt(c));

    this.el = h(
      'div',
      { class: 'hud', hidden: true },
      div('pain'),
      this.marksEl,
      this.blind,
      this.dirs,
      this.behindEl,
      this.cross.el,
      this.hitm,
      this.aimedEl,
      h('div', { class: 'tl' }, this.radar.canvas, this.job, this.contractEl, this.feathersEl),
      h('div', { class: 'tc' }, this.score, this.nightEl, this.runEl, this.rangeEl),
      h('div', { class: 'tr' }, this.fpsEl, this.feedEl),
      h(
        'div',
        { class: 'bl' },
        this.chat,
        this.matesEl,
        this.perksEl,
        this.pts,
        h('div', { class: 'kits' }, this.pulse, this.evade, this.lethal, this.tactical, this.revives, this.armour),
        this.vital
      ),
      h('div', { class: 'bc' }, this.caps, this.spdBox),
      h(
        'div',
        { class: 'br' },
        this.streakBox,
        h('div', { class: 'guns2' }, this.otherEl, this.gunEl),
        h('div', { class: 'gun' }, gun, tier),
        this.ammo
      ),
      this.events,
      this.bannerEl,
      this.countEl,
      this.waveEl,
      this.promptEl,
      this.grabEl,
      this.hintEl,
      this.callEl,
      this.deadEl,
      this.tipEl,
      this.boardEl
    );
    root.append(this.el);
    addEventListener('resize', () => (this.solidT = 0));
    this.hp = new Int(hp);
    this.vHp = new Var(this.hpBar, '--v');
    this.mag = new Int(mag);
    this.res = new Int(res);
    this.gun = new Txt(gun);
    this.tier = new Int(tier);
    this.spd = new Int(spd);
    this.sa = new Txt(sa);
    this.sb = new Txt(sb);
    this.st = new Txt(time);
    this.subText = new Txt(subText);
    this.vga = new Var(ga, '--v');
    this.vgb = new Var(gb, '--v');
    this.runT = new Txt(rt);
    this.runS = new Txt(rs);
    this.jobT = new Txt(jt);
    this.vJob = new Var(jm, '--v');
  }

  apply(s: Settings): void {
    this.crossColor = s.crossColor;
    this.solidT = 0;
    this.fpsEl.hidden = !s.showFps;
    this.fpsT = 0;
  }
  show(on: boolean): void {
    this.el.hidden = !on;
  }
  reset(): void {
    for (const e of [this.feedEl, this.lines, this.bannerEl, this.caps, this.chat, this.marksEl, this.callEl]) e.replaceChildren();
    this.marks.clear();
    this.bannerQ = [];
    this.bannerT = this.eventT = this.callT = 0;
    this.endEvents();
    this.killer = null;
    this.dead(null);
    this.classes(null);
    this.prompt(null);
    this.board(null);
    this.tip(null);
    this.runEl.hidden = true;
    this.rangeEl.hidden = true;
    this.score.hidden = false;
    this.nightEl.hidden = true;
    this.perksKey = this.matesKey = this.restKey = this.choiceKey = this.contractKey = this.aimedKey = '';
    for (const e of [this.restEl, this.choiceEl, this.contractEl, this.feathersEl, this.armour, this.revives]) e.hidden = true;
    this.aimedEl.replaceChildren();
    this.hint(null);
    this.behind(null);
    this.tellTouch(false, false);
    this.vPts = NaN;
    for (const e of [this.waveEl, this.perksEl, this.matesEl]) e.replaceChildren();
    this.subText.set('');
    this.zones([]);
    this.lastPoint.hidden = true;
    this.job.hidden = true;
    this.countdown('');
    this.dirT.fill(0);
  }

  frame(f: HudFrame, yaw: number, dt: number): void {
    const hp = Math.max(0, Math.ceil(f.hp));
    this.hp.set(hp);
    this.vHp.set(hp / f.maxHp);
    if (f.maxHp !== this.hpMax) {
      this.hpMax = f.maxHp;
      this.hpBar.style.setProperty('--n', String(Math.round(f.maxHp / 12.5)));
    }
    toggle(this.el, 'out', hp === 0);
    toggle(this.el, 'low', hp > 0 && hp <= f.maxHp * 0.35);
    this.vPulse.set(f.pulse);
    toggle(this.pulse, 'off', f.pulse < 1);
    this.vEvade.set(f.evade);
    toggle(this.evade, 'off', f.evade < 1);
    if (f.lethal.id !== this.lethalId) {
      this.lethalId = f.lethal.id;
      fill(this.lethal, equipmentIcon(f.lethal.id), this.lethalN);
    }
    if (f.tactical.id !== this.tacticalId) {
      this.tacticalId = f.tactical.id;
      fill(this.tactical, equipmentIcon(f.tactical.id), this.tacticalN);
    }
    if (this.nLethal.set(f.lethal.n)) toggle(this.lethal, 'off', f.lethal.n < 1);
    if (this.nTactical.set(f.tactical.n)) toggle(this.tactical, 'off', f.tactical.n < 1);
    const pts = f.points ?? -1;
    if (pts !== this.vPts) {
      const by = pts - this.vPts;
      this.vPts = pts;
      fill(this.pts, pts < 0 ? '' : t('cost', { n: cash(pts) }), pts >= 0 && this.gainEl);
      if (pts >= 0 && by) this.gain(by);
    }
    this.streaks(f);

    this.mag.set(f.mag);
    this.res.set(f.reserve);
    if (f.cap !== this.cap) {
      this.cap = f.cap;
      // A belt would be a solid line, so one tick stands for five rounds there
      this.magBar.style.setProperty('--n', String(Math.max(1, Math.ceil(f.cap / (f.cap > 40 ? 5 : 1)))));
    }
    const loading = f.reload !== undefined;
    this.vMag.set(loading ? f.reload! : Math.min(1, f.mag / f.cap));
    toggle(this.ammo, 'loading', loading);
    toggle(this.ammo, 'low', !loading && f.mag <= f.cap * 0.25);
    if (f.weapon !== this.weapon) setGunShape(this.gunEl, (this.weapon = f.weapon));
    if (f.other !== this.other) setGunShape(this.otherEl, (this.other = f.other));
    // The night shift begins with one gun
    toggle(this.otherEl, 'none', !f.other);
    this.gun.set(f.gun);
    toggle(this.ammo, 'gone', f.knife);
    toggle(this.gunEl, 'gone', f.knife);
    this.tier.set(f.tier || NaN);

    this.spd.set(Math.round(f.kmh));
    this.vSpd.set(Math.min(1, f.kmh / 55));
    this.cross.frame(f.aim, this.crossColor, dt);
    toggle(this.spdBox, 'gain', f.strafe > 0.6);
    this.vBlind.set(f.blind);
    this.radar.jammed = f.jammed;
    if (f.fps !== null && (this.fpsT -= dt) <= 0) {
      this.fpsT = FPS_EVERY;
      this.fps.set(Math.round(f.fps));
    }

    if (this.eventT > 0 && (this.eventT -= dt) <= 0) this.endEvents();
    if (this.callT > 0 && (this.callT -= dt) <= 0) this.callEl.replaceChildren();
    this.bannerT -= dt;
    if (this.bannerT < 0) this.nextBanner();
    if (this.runDT > 0 && (this.runDT -= dt) <= 0) this.runD.textContent = '';
    for (let i = 0; i < 6; i++) {
      if (this.dirT[i] <= 0) continue;
      this.dirT[i] -= dt;
      const e = this.dirs.children[i] as HTMLElement;
      e.style.opacity = String(Math.max(0, Math.min(1, this.dirT[i] * 1.6)));
      e.style.transform = `rotate(${yaw - this.dirA[i]}rad)`;
    }
  }
  /** What was just earned or paid, next to the account. */
  private gain(by: number): void {
    this.gainEl.textContent = `${by > 0 ? '+' : '−'}${cash(Math.abs(by))}`;
    toggle(this.gainEl, 'less', by < 0);
    this.gainEl.getAnimations().forEach((a) => a.cancel());
    this.gainEl.animate(
      [
        { opacity: 0, transform: 'translateX(-0.6em)' },
        { opacity: 1, transform: 'none', offset: 0.15 },
        { opacity: 1, transform: 'none', offset: 0.7 },
        { opacity: 0, transform: 'none' },
      ],
      { duration: 1300, easing: 'cubic-bezier(.2,.8,.2,1)' }
    );
  }
  private streaks(f: HudFrame): void {
    let next = true;
    for (let i = 0; i < 3; i++) {
      const s = f.streaks[i];
      if (this.rows[i].el.hidden === !!s) this.rows[i].el.hidden = !s;
      if (!s) continue;
      // Only the closest one says how much is missing
      const waits = s.n === 0 && next;
      if (waits) next = false;
      const won = this.rows[i].set(s, waits ? Math.max(0, STREAK_COST[s.id] - f.run) : NaN);
      if (won) {
        fill(
          this.callEl,
          streakIcon(s.id),
          h('b', null, t('streak_ready', { name: tx(`st_${s.id}`) })),
          h('span', { class: 'keycap' }, s.key)
        );
        this.callT = CALL_TIME;
      }
      if (s.n > 0 !== this.ready[i]) {
        this.ready[i] = s.n > 0;
        this.onStreak?.(i, s.id, s.n > 0);
      }
    }
  }
  private nextBanner(): void {
    const n = this.bannerQ.shift();
    if (n) {
      this.bannerEl.className = `banner ${n.tone}`;
      fill(this.bannerEl, h('b', null, n.text), n.sub && h('span', null, n.sub));
      this.bannerT = this.bannerQ.length ? 1.2 : 2.2;
    } else if (this.bannerEl.firstChild) this.bannerEl.replaceChildren();
  }

  hit(kind: 'body' | 'head' | 'kill' | 'crown'): void {
    const dead = kind === 'kill' || kind === 'crown';
    // The second bullet of a burst must not take the mark of the kill away
    if (!dead && this.hitAnim?.playState === 'running' && /kill|crown/.test(this.hitm.className)) return;
    this.hitm.className = `hitm ${kind}`;
    this.hitAnim?.cancel();
    this.hitAnim = this.hitm.animate(
      [
        { opacity: 1, transform: `scale(${kind === 'crown' ? 1.95 : dead ? 1.6 : 1.25})` },
        { opacity: 1, transform: 'scale(1)', offset: 0.3 },
        { opacity: 1, transform: 'scale(1)', offset: dead ? 0.62 : 0.45 },
        { opacity: 0, transform: `scale(${dead ? 1.12 : 1})` },
      ],
      { duration: kind === 'crown' ? 520 : dead ? 440 : 210, easing: 'cubic-bezier(.2,.8,.2,1)' }
    );
  }
  /** `angle` is the world direction the damage came from. */
  hurt(angle: number): void {
    const i = this.dirN++ % 6;
    this.dirA[i] = angle;
    this.dirT[i] = 1.2;
  }
  /** Somebody strikes from outside the picture: `angle` is clockwise from straight ahead. */
  behind(angle: number | null): void {
    toggle(this.behindEl, 'on', angle !== null);
    if (angle !== null) this.vBehind.set(angle);
  }
  private hint(v: NightHud['hint']): void {
    const key = v ? `${v.text}|${v.key}` : '';
    if (key === this.hintKey) return;
    this.hintKey = key;
    this.hintEl.hidden = !v;
    if (!v) return;
    const [a, b2] = v.text.split('{key}');
    fill(this.hintEl, h('p', null, a, b2 !== undefined && h('span', { class: 'keycap' }, v.key || sign(v.sign)), b2));
  }
  /** Points next to the crosshair. Events that follow quickly add up to one number. */
  kill(title: string, points: string, medals: string[], alone = false): void {
    // In a horde the last line is enough, a list would only repeat itself
    if (alone) this.lines.replaceChildren();
    this.sum += parseInt(points.replace(/[^\d-]/g, ''), 10) || 0;
    this.eventT = EVENT_TIME;
    this.sumEl.textContent = `+${this.sum}`;
    // The number grows with what it stands for
    const k = 1.25 + Math.min(0.35, this.sum / 3000);
    this.sumEl.animate([{ transform: `scale(${k})` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
    this.lines.prepend(...(title ? [h('p', null, title)] : []), ...medals.map((m) => h('p', { class: 'extra' }, m)));
    while (this.lines.children.length > 5) this.lines.lastChild!.remove();
    toggle(this.events, 'on', true);
  }
  private endEvents(): void {
    this.sum = 0;
    toggle(this.events, 'on', false);
    this.lines.replaceChildren();
    this.sumEl.textContent = '';
  }
  /** `how.w` is a weapon id or a cause such as `melee`, `airstrike`, `frag`. */
  feed(a: { name: string; cls: string } | null, how: FeedHow, b: { name: string; cls: string }): void {
    if (b.cls === 'me') this.killer = { name: a?.name ?? '', how };
    const p = h(
      'p',
      { class: a?.cls === 'me' || b.cls === 'me' ? 'mine' : undefined },
      a && h('span', { class: a.cls }, a.name),
      this.mark(how),
      h('span', { class: b.cls }, b.name)
    );
    this.feedEl.append(p);
    while (this.feedEl.children.length > 5) this.feedEl.firstChild!.remove();
    setTimeout(() => p.remove(), 5200);
  }
  private mark(how: FeedHow): HTMLElement {
    return h(
      'span',
      { class: 'mark2', role: 'img', 'aria-label': how.label },
      causeMark(how.w),
      how.wall && sign('wall'),
      how.head && sign('head')
    );
  }
  banner(text: string, tone: 'good' | 'bad' | '' = '', sub?: string): void {
    if (this.bannerQ.length < 3) this.bannerQ.push({ text, tone, sub });
    if (this.bannerT > 1) this.bannerT = 0.9;
  }
  countdown(v: string): void {
    this.countEl.textContent = v;
    if (v)
      this.countEl.animate(
        [
          { fontStretch: '62%', opacity: 0 },
          { opacity: 1, offset: 0.15 },
          { fontStretch: '125%', opacity: 1 },
        ],
        { duration: 620, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }
      );
  }
  prompt(p: Prompt | null): void {
    const key = p ? `${p.key}|${p.label}|${p.cost}|${p.poor}|${p.note}|${p.hint}` : '';
    if (key !== this.promptKey) {
      this.promptKey = key;
      this.promptEl.hidden = !p;
      if (p) {
        fill(
          this.promptEl,
          p.note === undefined && h('span', { class: 'keycap' }, p.key),
          h('span', null, p.label),
          p.hold && h('small', null, t('hold_key')),
          p.note ? h('small', null, p.note) : p.cost ? h('em', null, t('cost', { n: cash(p.cost) })) : null,
          p.hint && h('small', null, p.hint),
          this.promptFill
        );
        toggle(this.promptEl, 'poor', !!p.poor);
        toggle(this.promptEl, 'quiet', p.note !== undefined);
        this.promptEl.style.setProperty('--pc', p.color ?? 'var(--sodium)');
      }
    }
    this.vPrompt.set(p?.k ?? 0);
  }
  /** Asks for the click that captures the mouse. */
  grab(on: boolean): void {
    if (this.grabEl.hidden !== on) return;
    this.grabEl.hidden = !on;
    if (on) fill(this.grabEl, sign('mouse'), h('span', null, t('mouse_grab')));
  }
  /** Shakes the prompt: not like this. */
  refuse(): void {
    this.promptEl.animate(
      [0, -7, 6, -4, 0].map((x) => ({ transform: `translateX(calc(-50% + ${x}px))` })),
      { duration: 260, easing: 'ease-out' }
    );
  }
  /** `k` is the time left on the ground, 0..1. */
  dead(v: { title: string; line: string; k?: number } | null): void {
    if (this.deadBar.hidden !== (v?.k === undefined)) this.deadBar.hidden = v?.k === undefined;
    if (v?.k !== undefined) this.vDead.set(v.k);
    const key = v ? v.title + v.line : '';
    if (key === this.deadKey) return;
    this.deadKey = key;
    this.deadEl.hidden = !v;
    if (!v) return;
    this.deadTitle.textContent = v.title;
    this.deadLine.textContent = v.line;
    // While watching someone else the gun that did it no longer matters
    const k = this.killer && v.title === t('killed_by', { name: this.killer.name }) ? this.killer.how : null;
    fill(this.deadGun, k && this.mark(k), k && h('span', null, isGun(k.w) ? gunName(k.w) : k.label));
  }
  /** Classes to choose from with the number keys while waiting for the next life. */
  classes(v: { names: string[]; active: number } | null): void {
    const key = v ? v.names.join('|') + v.active : '';
    if (key === this.classKey) return;
    this.classKey = key;
    this.classEl.hidden = !v;
    if (v)
      fill(
        this.classEl,
        ...v.names.map((n, i) => h('li', { class: i === v.active ? 'on' : undefined }, h('span', { class: 'keycap' }, String(i + 1)), n))
      );
  }
  caption(text: string): void {
    const p = h('p', null, text);
    this.caps.append(p);
    while (this.caps.children.length > 3) this.caps.firstChild!.remove();
    setTimeout(() => p.remove(), 1700);
  }
  say(name: string, text: string): void {
    const p = h('p', null, h('b', null, `${name}: `), text);
    this.chat.append(p);
    while (this.chat.children.length > 4) this.chat.firstChild!.remove();
    setTimeout(() => p.remove(), 6000);
  }

  scoreLine(s: ScoreLine | null, st: ModeState): void {
    if (this.score.hidden !== !s) this.score.hidden = !s;
    this.st.set(st.timeLeft > 0 ? clock(st.timeLeft) : '');
    if (!s) return;
    this.sa.set(String(s.a));
    this.sb.set(String(s.b));
    this.vga.set(Math.min(1, s.ka));
    this.vgb.set(Math.min(1, s.kb));
    this.subText.set(s.sub ?? '');
    this.zones(s.zones ?? []);
    const [a, b2] = [Number(s.a), Number(s.b)];
    const last = st.phase === 'live' && st.limit > 1 && Math.max(a, b2) === st.limit - 1;
    if (last === this.lastPoint.hidden) {
      this.lastPoint.hidden = !last;
      this.lastPoint.textContent = t('match_point');
      if (last) this.banner(t('match_point'), a === b2 ? '' : a > b2 ? 'good' : 'bad');
    }
  }
  private zones(list: NonNullable<ScoreLine['zones']>): void {
    while (this.zoneEls.length > list.length) this.zoneEls.pop()!.el.remove();
    list.forEach((z, i) => {
      let e = this.zoneEls[i];
      if (!e) {
        const el = h('span', { class: 'zone' }, h('b', null, z.label));
        this.zoneEls.push((e = { el, v: new Var(el, '--v', '', 0.01), color: '', fill: '' }));
        this.sub.append(el);
      }
      e.v.set(z.v);
      if (e.color !== z.color) e.el.style.setProperty('--zc', (e.color = z.color));
      if (e.fill !== z.fill) e.el.style.setProperty('--fill', (e.fill = z.fill));
    });
  }
  /** Night shift: the round in the middle, what counts right now below. */
  night(v: NightHud): void {
    if (this.nightEl.hidden) {
      this.nightEl.hidden = false;
      this.score.hidden = true;
      this.nightSub.set(t('s_round'));
      for (const e of this.fxEls) e.el.children[1].textContent = t(`pu_${e.id}`);
    }
    this.nRound.set(v.round || NaN);
    this.left.set([v.shift > 1 ? t('sh_shift', { n: v.shift }) : '', v.left].filter(Boolean).join(', '));
    this.rule.set(v.rules.join(', '));
    this.rest(v.rest, v.market, !!v.choice);
    this.tellTouch(v.market.open, !!v.rest);
    this.choice(v.choice);
    this.contract(v.contract);
    this.feathers(v.feathers);
    this.hint(v.hint);
    for (const e of this.fxEls) {
      const on = v.effects.find((x) => x.id === e.id);
      if (e.el.hidden === !!on) e.el.hidden = !on;
      if (!on) continue;
      e.n.set(Math.ceil(on.t));
      e.v.set(on.k);
      toggle(e.el, 'ends', on.t < 4);
    }
    this.bossEls.forEach((e, i) => {
      const x = v.bosses[i];
      if (e.el.hidden === !!x) e.el.hidden = !x;
      if (!x) return;
      e.name.set(x.name);
      e.v.set(x.k);
    });
    if (this.armour.hidden === v.armour > 0) this.armour.hidden = v.armour <= 0;
    this.nArmour.set(Math.ceil(v.armour));
    if (this.revives.hidden === v.kits > 0) this.revives.hidden = v.kits <= 0;
    this.nRevives.set(v.kits);
    const perks = v.perks.map((p) => p.id + p.level).join();
    if (perks !== this.perksKey) {
      this.perksKey = perks;
      fill(
        this.perksEl,
        ...v.perks.map((p) => h('span', { role: 'img', 'aria-label': `${tx(`g_${p.id}`)} ${p.level}` }, goodIcon(p.id), ...levelMark(p)))
      );
    }
    const mates = v.mates.map((m) => m.name + m.points + m.state).join();
    if (mates !== this.matesKey) {
      this.matesKey = mates;
      fill(this.matesEl, ...v.mates.map((m) => h('p', { class: m.state }, h('span', null, m.name), h('b', null, cash(m.points)))));
    }
    const aimed = v.aimed.join();
    if (aimed !== this.aimedKey) {
      this.aimedKey = aimed;
      fill(this.aimedEl, ...v.aimed.map((x) => h('span', null, traitIcon(x), tx(`tr_${x}`))));
    }
  }
  /** `bare` leaves the way on to the choice below, which says the same in more words. */
  private rest(v: NightHud['rest'], market: NightHud['market'], bare: boolean): void {
    if (this.restEl.hidden === !!v) this.restEl.hidden = !v;
    if (!v) return;
    this.nRest.set(v.t);
    const key = [v.key, v.me, v.n, v.of, bare, market.open, market.key].join();
    if (key === this.restKey) return;
    this.restKey = key;
    toggle(this.restEl, 'on', v.me);
    fill(
      this.restEl,
      h('span', null, t('nx_break')),
      this.restT,
      market.open && market.key && h('span', { class: 'keycap' }, market.key),
      market.open && market.key && h('span', null, t('market')),
      !bare && v.key && h('span', { class: 'keycap ready' }, v.key),
      !bare && v.key && h('span', null, t('mk_ready')),
      v.of > 1 && h('span', { class: 'num' }, `${v.n}/${v.of}`)
    );
  }
  private tellTouch(market: boolean, rest: boolean): void {
    const key = `${market}${rest}`;
    if (key === this.nightKey) return;
    this.nightKey = key;
    this.onNight?.(market, rest);
  }
  private choice(v: NightHud['choice']): void {
    if (this.choiceEl.hidden === !!v) this.choiceEl.hidden = !v;
    if (!v) return;
    this.vChoice.set(v.k);
    const key = [v.shift, v.pay, v.key, v.rest].join();
    if (key === this.choiceKey) return;
    this.choiceKey = key;
    fill(
      this.choiceEl,
      h('div', { class: 'leave' }, h('b', null, t('dc_leave')), h('span', null, t('dc_leave_how')), h('i', null)),
      h(
        'div',
        { class: 'stay' },
        h('b', null, t('dc_stay'), v.rest && v.key && h('span', { class: 'keycap' }, v.key)),
        h('span', null, t('dc_stay_how', { n: v.shift, p: v.pay }))
      )
    );
  }
  private feathers(v: NightHud['feathers']): void {
    const key = v.map((f) => `${f.name}${f.k}${f.done}${f.left}`).join();
    if (key === this.feathersKey) return;
    this.feathersKey = key;
    this.feathersEl.hidden = !v.length;
    fill(
      this.feathersEl,
      ...v.map((f) =>
        h(
          'p',
          { class: f.done ? 'done' : '' },
          h('i', null),
          h('span', null, f.name),
          h('b', { class: 'num' }, f.done ? '' : `${f.k}/${f.need}${f.left ? `, ${f.left} s` : ''}`)
        )
      )
    );
  }
  private contract(v: NightHud['contract']): void {
    if (this.contractEl.hidden === !!v) this.contractEl.hidden = !v;
    if (!v) return;
    this.vContract.set(v.state === 'done' ? 1 : v.need ? v.k / v.need : 0);
    const n = v.count ? `${v.k}/${v.need}` : '';
    const key = [v.name, n, v.prize, v.state].join();
    if (key === this.contractKey) return;
    this.contractKey = key;
    this.contractEl.className = `contract ${v.state}`;
    fill(
      this.contractEl,
      h('p', null, h('span', null, v.state === 'failed' ? t('b_contract_failed') : v.name), h('b', { class: 'num' }, n)),
      h('div', { class: 'meter' }),
      h('p', null, h('small', null, t('b_contract')), h('small', { class: 'num' }, `+${cash(v.prize)}`))
    );
  }
  /** A new round is a moment of its own: the number in the middle of the screen. `bad` marks the first line, `note` stands below. */
  wave(n: number, lines: string[], bad = false, note = ''): void {
    // The middle belongs to the round alone
    this.bannerQ = [];
    this.bannerEl.replaceChildren();
    fill(
      this.waveEl,
      h('small', null, t('s_round')),
      h('b', { class: 'num' }, String(n)),
      h('div', null, ...lines.map((x, i) => h('span', { class: bad && !i ? 'bad' : '' }, x))),
      note && h('p', null, note)
    );
    this.waveEl.getAnimations().forEach((a) => a.cancel());
    this.waveEl.animate(
      [
        { opacity: 0, transform: 'scale(1.5)' },
        { opacity: 1, transform: 'scale(1)', offset: 0.1, easing: 'linear' },
        { opacity: 1, transform: 'scale(.97)', offset: 0.8, easing: 'cubic-bezier(.6,0,.9,.4)' },
        { opacity: 0, transform: 'scale(.6) translateY(-4em)' },
      ],
      { duration: 3000, easing: 'cubic-bezier(.2,.8,.2,1)' }
    ).onfinish = () => this.waveEl.replaceChildren();
  }
  objective(text: string | null, k: number): void {
    if (this.job.hidden === !!text) this.job.hidden = !text;
    if (text) this.jobT.set(text);
    this.vJob.set(k);
    toggle(this.job, 'bare', k <= 0);
  }
  runInfo(time: number | null, line: string): void {
    this.runEl.hidden = time === null;
    if (time === null) return;
    this.runT.set(lap(time));
    this.runS.set(line);
  }
  /** Shooting range: what the last shots were worth. */
  range(s: RangeSheet | null): void {
    this.rangeEl.hidden = !s;
    if (!s) return;
    const none = '–';
    this.rangeT[0].set(s.dmg ? `${s.dmg}${s.head ? ` ${t('rg_head')}` : ''}` : none);
    this.rangeT[1].set(s.dmg ? `${fmt(s.dist, 0)} m` : none);
    this.rangeT[2].set(s.kill === null ? none : `${Math.round(s.kill * 1000)} ms`);
    this.rangeT[3].set(s.kill === null ? none : String(s.hits));
    this.rangeT[4].set(s.shots ? `${Math.round((Math.min(s.met, s.shots) / s.shots) * 100)} %` : none);
  }
  split(d: number): void {
    this.runD.className = `split num ${d > 0 ? 'plus' : 'minus'}`;
    this.runD.textContent = `${d > 0 ? '+' : '−'}${fmt(Math.abs(d), 2)}`;
    this.runDT = 1.8;
  }
  tip(v: { text: string; keys: string[] } | null): void {
    const key = v ? v.text + v.keys.join() : '';
    if (key === this.tipKey) return;
    this.tipKey = key;
    this.tipEl.hidden = !v;
    if (v) fill(this.tipEl, h('b', null, v.text), h('p', null, ...v.keys.map((k) => h('span', { class: 'keycap' }, k))));
  }
  board(v: { title: string; head: string[]; rows: BoardRow[] } | null): void {
    if (!v && this.boardEl.hidden) return;
    this.boardEl.hidden = !v;
    if (v) fill(this.boardEl, h('h2', null, v.title), table(v.head, v.rows));
  }

  /** Labels pinned to places in the world. */
  setMarks(list: Mark[]): void {
    this.markRound++;
    if (performance.now() > this.solidT) {
      this.solidT = performance.now() + 1500;
      this.solid = [...this.el.querySelectorAll(':scope > :is(.tl, .tc, .bl, .bc, .br)')]
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width > 0);
    }
    for (const m of list) {
      let e = this.marks.get(m.id);
      if (!e) {
        const s = span();
        const el = h('div', null, s);
        e = { el, text: new Txt(s), seen: 0 };
        this.marks.set(m.id, e);
        this.marksEl.append(el);
      }
      e.seen = this.markRound;
      if (e.el.className !== m.cls) e.el.className = m.cls;
      e.text.set(m.text);
      let y = m.y;
      if (!m.cls.startsWith('dmg'))
        for (const r of this.solid) {
          if (m.x < r.left - 26 || m.x > r.right + 26 || y < r.top - 26 || y > r.bottom + 26) continue;
          y = r.top < innerHeight / 2 ? r.bottom + 26 : r.top - 26;
        }
      e.el.style.transform = `translate3d(${m.x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%)`;
      e.el.style.opacity = String(m.alpha ?? 1);
      if (m.color) e.el.style.setProperty('--c', m.color);
    }
    for (const [id, e] of this.marks)
      if (e.seen !== this.markRound) {
        e.el.remove();
        this.marks.delete(id);
      }
  }
  drawRadar(x: number, z: number, yaw: number, blips: Blip[], colors: { ally: string; foe: string }): void {
    this.radar.draw(x, z, yaw, blips, colors);
  }
}

export function table(head: string[], rows: BoardRow[]): HTMLElement {
  return h(
    'table',
    { class: 'tbl num' },
    h('thead', null, h('tr', null, ...head.map((x) => h('th', null, x)))),
    h(
      'tbody',
      null,
      ...rows.map((r) =>
        h('tr', { class: r.me ? 'me' : (r.side ?? '') }, h('td', null, r.name), ...r.cells.map((c) => h('td', null, String(c))))
      )
    )
  );
}
