import { fmt, t, tx } from '../i18n';
import { MAX_PLANKS } from '../maps/World';
import { isWonder } from '../weapons/WonderDefs';
import { bellCost, bellRests, hasBow, LATE, owlSpot, ripe, strung } from '../modes/nightOwls';
import { complete, FEATHERS, isBow, PLACES, TRIAL } from '../weapons/BowDefs';
import { BOX_COST, quote, rollOf, USE_RANGE, wareAt } from '../modes/night';
import type { Actor, BossKind, ZombieKind } from '../sim/Actor';
import type { ContractState, SimEvent } from '../sim/events';
import { magOf } from '../weapons/Gunsmith';
import { SLAM } from '../sim/Horde';
import { behind, toward } from './Behind';
import { Hints, type HintId } from './Hints';
import type { Match } from '../sim/Match';
import { picksOf } from '../modes/nightTrophies';
import { GOODS, TROPHIES, type WareId } from '../modes/goods';
import { open } from '../modes/nightMarket';
import { payAt } from '../modes/nightRules';
import type { Hud, NightHud, Prompt } from '../ui/Hud';
import type { MarketView } from '../ui/Market';
import { gunName } from '../ui/icons';
import type { Blip } from '../ui/Radar';
import { OWL_RED } from '../view/OwlView';
import type { Stage } from '../view/Stage';
import { cssColor, STATION_COLOR } from '../view/Stations';
import type { WeaponSystem } from '../weapons/WeaponSystem';
import { offers, suggest } from './Offer';
import { clamp, damp } from './Rng';
import { knowsNight, loadHints, saveHints, type Progress, type SavedRun } from './Storage';
import type { Vec3 } from './types';
import { noTally, type Tally } from './Workshop';

const WARN = 0xff4b2a;
/** What each announcement sounds like. */
const OMEN = {
  slam: 'warn',
  fuse: 'swell',
  scream: 'breath',
  crouch: 'coil',
  throw: 'heave',
  aim: 'snort',
  charge: 'charge',
  call: 'call',
  grasp: 'grasp',
} as const;
/** How long the timed drops last, for their bars. */
const DOUBLE = 25;
const INSTAKILL = 20;
/** Seconds a contract stays on the screen after it was decided. */
const CONTRACT_REST = 4;

/** This many this near is a fight, and so is a hit a moment ago. Nobody reads then. */
const CROWD = 3;
const NEAR = 8;
const HURT_REST = 2.5;
/** Seconds the middle of the screen belongs to a new round. */
const SPLASH = 3.4;
/** How long the sign for a blow from behind stays after its reason, so that it never flashes. */
const LINGER = 0.18;

/** What took a player down: a kind of zombie, or `boss_n`, or something without a name. */
export interface Fall {
  by: ZombieKind | `boss_${BossKind}` | 'self' | 'fall' | 'other';
  round: number;
}

/** How a night went, for the last page and for the books. */
export interface NightReport {
  round: number;
  tally: Tally;
  /** Everything ever earned in this run, spent or not. */
  earned: number;
  built: { id: WareId; level: number }[];
  /** The contract with the highest prize. */
  contract: { name: string; prize: number } | null;
  /** The last time this player went down. Nothing for those who got away. */
  fall: Fall | null;
}

/**
 * The night shift as this player sees and hears it. The rules live in modes/night, everything shared by all modes in Play;
 * here is what only this mode has: rounds, machines, drops, warnings, boss.
 */
export class NightDesk {
  private drops = new Map<number, Vec3>();
  private bosses: Actor[] = [];
  private downMax = 1;
  private tally: Tally = noTally();
  private earned = 0;
  private trophyT = 0;
  private account = NaN;
  private contract: { name: string; prize: number } | null = null;
  /** The contract of this round, and how long a decided one is still shown. */
  private offered: ContractState | null = null;
  private contractT = 0;
  /** A new round began. */
  public onRound: (() => void) | null = null;
  private fresh = false;
  private fall: Fall | null = null;
  private hints: Hints;
  private due = new Set<HintId>();
  /** Seconds since the last splash of a round. */
  private splash = 0;
  private near = 0;
  /** Whoever is about to hit from outside the picture, and how long the sign for it still stays. */
  private threat: Actor | null = null;
  private threatT = 0;
  /** What the music should do, 0..1. */
  public mood = 0.2;
  public onWare: ((ware: WareId) => void) | null = null;

  constructor(
    private stage: Stage,
    private hud: Hud,
    private match: Match,
    private me: Actor,
    private guns: WeaponSystem,
    calm: boolean,
    progress: Progress
  ) {
    this.hints = new Hints(loadHints(), saveHints, knowsNight(progress));
    const { night, audio } = stage;
    night.load(match);
    night.calm = calm;
    night.onWarn = (kind, a) => audio.zombie(OMEN[kind], [a.x, a.y + 1.4, a.z], a.zombie === 'boss' ? 1 : a.size);
    night.onBox = (what, at) => audio.station(what, at);
  }

  // ---- market and books -----------------------------------------------------------

  /** The break between two rounds. */
  get resting(): boolean {
    return (this.match.state.waitNext ?? 0) > 0 && this.match.state.phase === 'live';
  }
  get canShop(): boolean {
    const { me, match: m } = this;
    if (!me.mobile || m.state.phase !== 'live') return false;
    return open(m, me);
  }
  stall(): MarketView {
    const { me, match: m } = this;
    const st = m.state;
    const { slot } = this.guns;
    const all = offers(m, me);
    return {
      points: me.points,
      wait: this.resting ? st.waitNext! : 0,
      round: st.round,
      left: st.left ?? 0,
      ready: { me: !!st.ready?.includes(me.id), n: st.ready?.length ?? 0, of: m.people().length },
      weapon: slot.id,
      offers: all,
      trophies: all.filter((o) => o.shelf === 'trophies' && o.state === 'ok'),
      best: suggest(all, me, (slot.mag + slot.reserve) / (magOf(slot.stats, slot.tier) * (1 + slot.stats.base.reserveMags))),
    };
  }
  private books(dt: number): void {
    const { me } = this;
    const st = this.match.state;
    if (me.points > this.account) this.earned += me.points - this.account;
    this.account = me.points;
    if (this.contractT > 0) this.contractT -= dt;
    if (this.trophyT > 0 && (this.trophyT -= dt) <= 0 && picksOf(this.match, me)) this.hud.banner(t('b_trophy'), 'good', t('b_trophy_d'));
    // Whoever takes the best one down needs it before it is replaced
    if (st.contract) this.offered = st.contract;
  }
  /** What is saved with a run, apart from the rules' own part. */
  save(): Pick<SavedRun, 'round' | 'tally' | 'earned'> {
    return { round: this.match.state.round, tally: this.sum(false), earned: this.earned };
  }
  /** Goes on with the books of a saved run. */
  resume(s: Pick<SavedRun, 'tally' | 'earned'>): void {
    this.tally = { ...s.tally };
    this.earned = s.earned;
    this.account = this.me.points;
    this.drops.clear();
  }
  private sum(escaped: boolean): Tally {
    const st = this.match.state;
    return {
      ...this.tally,
      rounds: Math.max(0, this.resting || escaped ? st.round : st.round - 1),
      shifts: (st.shift ?? 0) + (escaped ? 1 : 0),
    };
  }
  report(escaped: boolean): NightReport {
    const { me, match: m } = this;
    // Goods first by what was put into them, so the page starts with what made the run
    const built = [...TROPHIES, ...GOODS]
      .filter((g) => !g.spent)
      .map((g) => ({ id: g.id as WareId, level: (g.team ? (m.state.team ?? {}) : g.gun ? {} : me.wares)[g.id] ?? 0 }))
      .concat(this.guns.slots.map((s) => ({ id: `gun_${s.id}` as WareId, level: Math.max(1, s.tier) })))
      .filter((x) => x.level > 0)
      .sort((x, y) => Number(y.id.startsWith('gun_')) - Number(x.id.startsWith('gun_')) || y.level - x.level);
    return {
      round: m.state.round,
      tally: this.sum(escaped),
      earned: this.earned,
      built,
      contract: this.contract,
      fall: escaped ? null : this.fall,
    };
  }

  // ---- events ---------------------------------------------------------------------

  /** Returns true when nothing else has to happen. */
  on(e: SimEvent): boolean {
    const { hud, me, match: m } = this;
    const { night, audio } = this.stage;
    switch (e.t) {
      case 'kill':
        if (m.actors.get(e.id)?.zombie === 'boss') {
          this.tally.bosses++;
          this.hints.learn('boss');
          // A moment later, when the blow has faded
          this.trophyT = 2.6;
        }
        if (e.id === me.id && e.w === 'fall') this.fall = { by: 'fall', round: m.state.round };
        return false;
      case 'hurt':
        if (e.id === me.id && e.hp <= 0) this.fall = { by: this.striker(e.by), round: m.state.round };
        return false;
      case 'ware':
        if (e.id === me.id) {
          this.hints.learn('market');
          this.onWare?.(e.ware);
        }
        return false;
      case 'owl':
        this.stage.owls.on(e, m);
        if (e.k === 'full') hud.banner(t('owl_full'), 'good', tx(`part_${e.part}`));
        else if (e.k === 'take' && e.by === me.id) hud.banner(tx(`part_${e.part}`), 'good', tx(`part_${e.part}_d`));
        else if (e.k === 'feather' && e.by === me.id)
          hud.banner(tx(`feather_${e.f}`), 'good', t(ripe(me) ? 'feather_all' : 'feather_next'));
        else if (e.k === 'thirteen') hud.banner(t('bell_thirteen'), 'good', t('bell_thirteen_d'));
        else if (e.k === 'string' && e.full && e.by === me.id) hud.banner(t('bow_full'), 'good', t('bow_full_d'));
        else if (e.k === 'string' && e.by === me.id && !e.fresh) hud.banner(t('bow_new'), 'good', this.parts(me.bow ?? {}));
        else if (e.k === 'bell') hud.banner(t('bell_rang'), 'good');
        return false;
      case 'spawn': {
        const a = m.actors.get(e.id);
        if (e.id === me.id || (a && a.kind !== 'zombie')) return false;
        night.rise(e.p, a?.size ?? 1);
        audio.zombie('rise', e.p, a?.size ?? 1);
        return true;
      }
      case 'banner':
        return this.banner(e);
      case 'power': {
        if (e.p) {
          this.drops.set(e.id, e.p);
          audio.station('drop', e.p);
          return true;
        }
        const p = this.drops.get(e.id);
        this.drops.delete(e.id);
        if (!e.by) return true;
        if (p) night.taken(p, e.kind);
        audio.ui('power');
        hud.banner(tx(`pu_${e.kind}`), 'good');
        return true;
      }
      case 'grant': {
        const at = this.station(e.id, e.what);
        if (e.id === me.id && e.what === 'arsenal') this.hints.learn('box');
        if (at < 0 || e.cost <= 0) return false;
        const s = m.world.def.zombieStations[at];
        const p: Vec3 = [s.x, s.y + 1, s.z];
        if (s.kind === 'arsenal') audio.station(m.state.box && isWonder(m.state.box.w) ? 'wonder' : 'open', p);
        else audio.station(s.kind === 'overclock' || s.kind === 'ammo' ? s.kind : 'perk', p);
        night.used(at);
        return false;
      }
      case 'deny':
        if (e.id !== me.id) return true;
        if (e.why === 'place') return false;
        audio.ui('deny');
        hud.refuse();
        return true;
      case 'planks': {
        const b = m.world.barricades[e.id].def;
        if (e.by === me.id) this.hints.learn('boards');
        if (!e.by) night.splinter(b.x, b.y + 0.3 + e.n * 0.2, b.z);
        return false;
      }
      case 'sign': {
        const a = m.actors.get(e.id);
        night.sign(e, a);
        audio.sign(e.what, e.p, e.r > 0, a?.zombie === 'boss');
        if (e.by === me.id && (e.what === 'guard' || e.what === 'plate' || e.what === 'ward')) hud.hit('body');
        return true;
      }
      case 'boom':
        if (e.kind === 'slam') night.wave(e.p, SLAM.radius, SLAM.speed, WARN);
        if (e.kind === 'nuke') night.wave(e.p, 40, 30, 0xffe2b0);
        return false;
    }
    return false;
  }
  /** Parts of a bow in words, without the name of their place. */
  private parts(b: Partial<Record<(typeof PLACES)[number], string>>): string {
    return PLACES.flatMap((k) => (b[k] ? [tx(`part_${b[k]}`)] : [])).join(', ');
  }
  private station(id: string, what: string): number {
    const a = this.match.actors.get(id);
    if (!a) return -1;
    return this.match.world.def.zombieStations.findIndex((s) => s.kind === what && Math.hypot(a.x - s.x, a.z - s.z) < 4);
  }
  private striker(id: string): Fall['by'] {
    if (id === this.me.id) return 'self';
    const a = this.match.actors.get(id);
    return a?.zombie ? (a.zombie === 'boss' ? `boss_${a.boss}` : a.zombie) : 'other';
  }
  private banner(e: Extract<SimEvent, { t: 'banner' }>): boolean {
    const { hud } = this;
    const { audio, night } = this.stage;
    switch (e.key) {
      case 'go':
      case 'gate':
        return true;
      case 'round': {
        const special = e.name === 'boss' || e.name === 'rush';
        const rules = this.rules();
        hud.wave(
          e.n ?? 1,
          [...(special ? [tx(`b_${e.name}`)] : []), ...(rules.length ? rules : e.name && !special ? [tx(`mu_${e.name}`)] : [])],
          special,
          this.match.state.contract && `${t('b_contract')}: ${contractName(this.match.state.contract)}`
        );
        this.fresh = true;
        this.splash = 0;
        night.round();
        audio.night(e.name === 'boss' ? 'boss' : 'start');
        return true;
      }
      case 'clear':
        hud.banner(t('b_clear'));
        audio.night('end');
        return true;
      case 'quest_done':
        this.hints.learn('job');
        hud.banner(t('b_quest_done'), 'good');
        audio.night('job');
        return true;
      case 'boss':
        hud.banner(t('b_boss'), 'bad');
        audio.night('boss');
        return true;
      case 'contract': {
        const c = this.match.state.contract;
        this.contractT = CONTRACT_REST;
        if (c) hud.banner(t('b_contract'), '', contractName(c));
        return true;
      }
      case 'contract_done': {
        const c = this.offered;
        this.contractT = CONTRACT_REST;
        this.tally.contracts++;
        if (c && c.prize > (this.contract?.prize ?? 0)) this.contract = { name: contractName(c), prize: c.prize };
        hud.banner(t('b_contract_done', { n: fmt(e.n ?? 0) }), 'good');
        audio.night('job');
        return true;
      }
      case 'contract_failed':
        this.contractT = CONTRACT_REST;
        hud.banner(t('b_contract_failed'));
        audio.ui('deny');
        return true;
      case 'stay':
        hud.banner(t('b_stay', { n: (e.n ?? 0) + 1 }), 'good');
        audio.night('job');
        return true;
      case 'extract': {
        hud.banner(t('b_extract'), 'good');
        const p = this.match.state.quest?.at;
        if (p) audio.station('extract', p);
        return true;
      }
    }
    return false;
  }

  private rules(): string[] {
    const s = this.match.state;
    return (s.rules ?? (s.mutator ? [s.mutator] : [])).map((r) => tx(`mu_${r}`));
  }

  view(dt: number): void {
    const m = this.match;
    this.stage.night.update(dt, m, this.me);
    // In fast, out slowly
    const late = m.state.bell?.late ?? 0;
    this.stage.map.late(clamp(Math.min((LATE - late) * 0.8, late * 0.25), 0, 1));
    this.books(dt);
    if (this.fresh) {
      this.fresh = false;
      this.onRound?.();
    }
    this.splash += dt;
    this.threatT -= dt;
    this.near = 0;
    let near = 0;
    this.bosses.length = 0;
    for (const a of m.actors.values()) {
      if (a.kind !== 'zombie' || !a.alive) continue;
      if (a.zombie === 'boss') this.bosses.push(a);
      const d = Math.hypot(a.x - this.me.x, a.z - this.me.z);
      if (d < 18) near++;
      if (d < NEAR && a.doing !== 'rise') this.near++;
    }
    const { me } = this;
    this.moments();
    this.hints.step(dt, this.due, !me.mobile || this.near >= CROWD || me.sinceHurt < HURT_REST || this.splash < SPLASH);
    const pause = (m.state.waitNext ?? 0) > 0;
    const goal = pause || m.state.phase !== 'live' ? 0.08 : this.bosses.length ? 1 : 0.3 + clamp(near / 12, 0, 1) * 0.6;
    this.mood = damp(this.mood, goal, goal > this.mood ? 1.6 : 0.6, dt);
  }

  /** Which of the short lines would fit now. */
  private moments(): void {
    const { me, match: m, due } = this;
    const st = m.state;
    due.clear();
    if (st.phase !== 'live' || !st.round) return;
    if (m.people().some((a) => a !== me && a.downed)) due.add('mate');
    if (this.bosses.length) due.add('boss');
    if (this.resting && this.canShop) due.add('market');
    const close = (p: { x: number; y: number; z: number }, r: number) => Math.hypot(me.x - p.x, me.z - p.z) < r && Math.abs(me.y - p.y) < 2;
    if (!st.box && me.points >= BOX_COST && m.world.def.zombieStations.some((s) => s.kind === 'arsenal' && close(s, 6))) due.add('box');
    if (m.world.barricades.some((b) => b.planks < MAX_PLANKS && close(b.def, b.def.w / 2 + 4))) due.add('boards');
    if (st.quest?.at && st.quest.key !== 'extract') due.add('job');
  }
  private hint(keys: { market: string; use: string }): NightHud['hint'] {
    const id = this.hints.now;
    if (!id) return null;
    const market = id === 'market';
    return {
      text: t(`hint_${id}`, {
        key: '{key}',
        n: fmt(BOX_COST),
        name: this.match.people().find((a) => a !== this.me && a.downed)?.name ?? '',
      }),
      key: market ? keys.market : keys.use,
      sign: market ? 'market' : 'use',
    };
  }
  /** The sign for a blow from outside the picture. `half` is half the width of the picture as an angle. */
  guard(yaw: number, half: number): void {
    const { me, match: m, hud } = this;
    const col = m.world.col;
    this.threat = me.mobile
      ? behind({ x: me.x, y: me.y, z: me.z, yaw, half }, m.actors.values(), this.threat, (a) =>
          col.canSee(a.x, a.y + 1.1, a.z, me.x, me.y + me.height * 0.6, me.z)
        )
      : null;
    if (this.threat) this.threatT = LINGER;
    if (!me.mobile || this.threatT <= 0) hud.behind(null);
    else if (this.threat) hud.behind(yaw - toward(me, this.threat));
  }

  show(keys: { market: string; next: string; use: string }, aimed: Actor | null): void {
    const { me, match: m } = this;
    const st = m.state;
    const fx = st.effects;
    const rest = this.resting;
    const c = st.contract;
    const q = st.quest;
    const leaving = q?.key === 'extract';
    const v: NightHud = {
      round: st.round,
      shift: (st.shift ?? 0) + 1,
      left: !st.round || rest ? '' : t('left', { n: st.left ?? 0 }),
      rules: rest ? [] : this.rules(),
      market: { open: this.canShop, key: keys.market },
      rest: rest
        ? {
            t: Math.ceil(st.waitNext!),
            key: keys.next,
            me: !!st.ready?.includes(me.id),
            n: st.ready?.length ?? 0,
            of: m.people().length,
          }
        : null,
      contract:
        c && (!(c.done || c.failed) || this.contractT > 0)
          ? {
              name: contractName(c),
              k: c.k,
              need: c.need,
              // Seconds would only flicker, the bar says enough
              count: c.need > 1 && c.key !== 'fast',
              prize: c.prize,
              state: c.done ? 'done' : c.failed ? 'failed' : '',
            }
          : null,
      effects: [],
      perks: [...TROPHIES, ...GOODS].flatMap((g) => {
        const level = g.shelf === 'perks' || g.shelf === 'trophies' ? (me.wares[g.id] ?? 0) : 0;
        return level > 0 ? [{ id: g.id, level, max: g.max ?? level }] : [];
      }),
      armour: me.armour,
      kits: me.phoenix,
      mates: m
        .people()
        .filter((a) => a !== me)
        .map((a) => ({ name: a.name, points: a.points, state: a.downed ? 'down' : a.alive ? '' : 'gone' })),
      bosses: this.bosses.map((b) => ({ name: bossName(b), k: clamp(b.hp / b.maxHp, 0, 1) })),
      choice: leaving
        ? { shift: (st.shift ?? 0) + 2, pay: Math.round((payAt((st.shift ?? 0) + 1) - 1) * 100), k: q.k, key: keys.next, rest }
        : null,
      aimed: aimed?.zombie ? traitsOf(aimed) : [],
      feathers: this.feathers(),
      hint: this.hint(keys),
    };
    if (fx && fx.double > 0) v.effects.push({ id: 'double', t: fx.double, k: fx.double / DOUBLE });
    if (fx && fx.instakill > 0) v.effects.push({ id: 'instakill', t: fx.instakill, k: fx.instakill / INSTAKILL });
    this.hud.night(v);
  }

  /** How far the bow in the hands is with its feathers. Nothing when it has them, or is not there. */
  private feathers(): NightHud['feathers'] {
    const { me, match: m } = this;
    if (!isBow(this.guns.slot.id) || !me.bow || me.bow.full) return [];
    return FEATHERS.map((f, i) => {
      const done = me.trials[i] >= TRIAL[f];
      const ringing = m.state.chimes?.filter((s) => s > 0) ?? [];
      const [k, need] = f === 'chimes' && !done ? [ringing.length, m.state.chimes?.length ?? 5] : [me.trials[i], TRIAL[f]];
      const left = f === 'chimes' && !done && ringing.length ? Math.ceil(Math.min(...ringing)) : 0;
      return { name: tx(`trial_${f}`), k: done ? need : k, need, done, left };
    });
  }

  /** Zone the contract of this round is about, or -1. */
  get zone(): number {
    const c = this.match.state.contract;
    return c?.key === 'zone' && !c.done && !c.failed ? (c.zone ?? 0) : -1;
  }

  /** Text and time left while lying on the ground. */
  down(): { title: string; line: string; k?: number } {
    const d = this.match.state.down?.find((x) => x.id === this.me.id);
    this.downMax = d ? Math.max(this.downMax, d.t) : 1;
    const k = d ? d.t / this.downMax : 1;
    // Getting up alone fills the bar, waiting for help empties it
    return { title: t('you_down'), line: t(d?.self ? 'self_revive' : 'wait_help'), k: d?.self ? 1 - k : k };
  }

  /** What the use key would do here. */
  prompt(key: string, held: number): Prompt | null {
    const { me, match: m, guns } = this;
    if (!me.mobile) return null;
    const w = m.world;
    const near = (x: { x: number; y: number; z: number }, r: number) => Math.hypot(me.x - x.x, me.z - x.z) < r && Math.abs(me.y - x.y) < 2;
    const down = m.people().find((o) => o !== me && o.downed && near(o, 2.2));
    if (down) return { key, label: t('use_revive', { name: down.name }), hold: true, k: clamp(held / 2.4, 0, 1) };
    const q = m.state.quest;
    if (q?.key === 'fuse' && q.at && near({ x: q.at[0], y: q.at[1], z: q.at[2] }, 2.4))
      return { key, label: t('use_fuse'), hold: true, k: q.k };
    const owl = this.owlPrompt(key);
    if (owl) return owl;
    const board = w.barricades.find((b) => b.planks < MAX_PLANKS && near(b.def, b.def.w / 2 + 1.2));
    if (board) return { key, label: t('use_repair'), hold: true, k: clamp(held / 0.55, 0, 1) };
    const pay = (label: string, n: number, color?: string): Prompt => ({ key, label, k: 0, cost: n, poor: me.points < n, color });
    const gate = w.gates.find((g) => !g.open && near(g.def, Math.max(g.def.w, g.def.d) / 2 + 1.6));
    if (gate) return pay(t('use_gate'), gate.def.cost);
    const s = w.def.zombieStations.find((x) => near(x, USE_RANGE));
    if (!s) return null;
    const color = cssColor(STATION_COLOR[s.kind]);
    const label = tx(`use_${s.kind}`);
    const box = m.state.box;
    if (s.kind === 'arsenal' && box) {
      if (box.by !== me.id) return { key, label, k: 0, note: t('deny_busy') };
      if (box.t < rollOf(box.w)) return { key, label: t('box_roll'), k: 0, note: '' };
      return { key, label: t('box_take', { name: gunName(box.w) }), k: 0, color };
    }
    const ware = wareAt(s.kind);
    if (!ware) return pay(label, BOX_COST, color);
    const ask = quote(m, me, ware);
    if (ask.why === 'max') return { key, label, k: 0, note: t('deny_max') };
    if (ware === 'overclock') return pay(t('tier_next', { name: gunName(guns.slot.id), n: ask.level + 1 }), ask.price, color);
    return pay(label, ask.price, color);
  }

  /** Owls, the stand and the bell. The rules ask the same `owlSpot`. */
  private owlPrompt(key: string): Prompt | null {
    const { me, match: m } = this;
    const at = owlSpot(m, me);
    if (!at) return null;
    const color = cssColor(OWL_RED);
    if (at.what === 'pellet')
      return { key, label: t('use_pellet', { name: tx(`part_${at.part}`) }), k: 0, hint: tx(`part_${at.part}_d`), color };
    if (at.what === 'bell') {
      const label = t('use_bell');
      const rests = bellRests(m);
      if (rests) return { key, label, k: 0, note: t('bell_rest', { n: rests }), color };
      const cost = bellCost(m);
      return { key, label, k: 0, cost, poor: me.points < cost, color };
    }
    const all = strung(me);
    if (!complete(all)) {
      const name = PLACES.filter((k) => !all[k])
        .map((k) => tx(`place_${k}`))
        .join(', ');
      return { key, label: t('use_stand'), k: 0, note: t('stand_missing', { name }), color };
    }
    if (!hasBow(me)) return { key, label: t('use_string'), k: 0, hint: this.parts(all), color };
    if (ripe(me)) return { key, label: t('use_feathers'), k: 0, hint: t('bow_full_d'), color };
    if (!Object.keys(me.parts).length) return { key, label: t('use_stand'), k: 0, note: t('deny_owned'), color };
    return { key, label: t('use_restring', { name: this.parts(me.parts) }), k: 0, color };
  }

  /** Machines on the radar, in their own colours. */
  blips(y: number): Blip[] {
    const { def } = this.match.world;
    const color = cssColor(OWL_RED);
    const mine = [...(def.owls ?? []).map((o) => o.at), ...(def.bowStand ? [def.bowStand.p] : []), ...(def.bell ? [def.bell.from] : [])];
    const own = mine.map((p): Blip => ({ x: p[0], z: p[2], dy: p[1] - y, kind: 'station', color }));
    return own.concat(this.machines(y));
  }
  private machines(y: number): Blip[] {
    return this.match.world.def.zombieStations.map((s) => ({
      x: s.x,
      z: s.z,
      dy: s.y - y,
      kind: 'station',
      color: cssColor(STATION_COLOR[s.kind]),
    }));
  }
  dispose(): void {
    const { night } = this.stage;
    night.onWarn = night.onBox = null;
    night.clear();
  }
}

/** A contract in words. The zones have the letters they carry on the map. */
export const contractName = (c: Pick<ContractState, 'key' | 'need' | 'zone'>): string =>
  tx(`co_${c.key}`, { n: c.need, z: 'ABCDEFGH'[c.zone ?? 0] });
const traitsOf = (a: Actor): string[] => a.traits;
/** Each of the four has a name of its own, and an elite one says so. */
const bossName = (a: Actor): string =>
  [a.boss ? tx(`boss_${a.boss}`) : t('boss_name'), ...traitsOf(a).map((x) => tx(`tr_${x}`))].join(', ');
