import { fmt, t, tx } from '../i18n';
import { MAX_PLANKS } from '../maps/World';
import { BOX_ROLL, priceOf, USE_RANGE } from '../modes/night';
import type { Actor } from '../sim/Actor';
import type { SimEvent } from '../sim/events';
import { SLAM } from '../sim/Horde';
import type { Match } from '../sim/Match';
import { GOODS, type GoodId, type WareId } from '../modes/goods';
import type { Hud, NightHud, Prompt } from '../ui/Hud';
import type { MarketView } from '../ui/Market';
import { gunName } from '../ui/icons';
import type { Blip } from '../ui/Radar';
import type { Stage } from '../view/Stage';
import { cssColor, STATION_COLOR } from '../view/Stations';
import type { WeaponSystem } from '../weapons/WeaponSystem';
import { offers, suggest, type Buyer } from './Offer';
import { clamp, damp } from './Rng';
import type { SavedRun } from './Storage';
import type { Vec3 } from './types';
import { noTally, startOf, type Tally } from './Workshop';

const WARN = 0xff4b2a;
/** How long the timed drops last, for their bars. */
const DOUBLE = 25;
const INSTAKILL = 20;
/** Metres to a machine at which the market opens during a round. */
const COUNTER = 4;
/** What every shift is worth more, in percent. */
const SHIFT_PAY = 15;
/** Seconds a contract stays on the screen after it was decided. */
const CONTRACT_REST = 4;

/** How a night went, for the last page and for the books. */
export interface NightReport {
  round: number;
  tally: Tally;
  /** Everything ever earned in this run, spent or not. */
  earned: number;
  built: { id: WareId; level: number }[];
  /** The contract with the highest prize. */
  contract: { key: string; prize: number } | null;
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
  private account = NaN;
  private contract: { key: string; prize: number } | null = null;
  /** The contract that was decided last, and how long it is still shown. */
  private decided = { key: '', t: 0 };
  /** A new round began. */
  public onRound: (() => void) | null = null;
  private fresh = false;
  /** What the music should do, 0..1. */
  public mood = 0.2;
  public onWare: ((ware: WareId) => void) | null = null;

  constructor(
    private stage: Stage,
    private hud: Hud,
    private match: Match,
    private me: Actor,
    private guns: WeaponSystem,
    calm: boolean
  ) {
    const { night, audio } = stage;
    night.load(match);
    night.calm = calm;
    night.onWarn = (kind, a) => audio.zombie(kind === 'slam' ? 'warn' : 'swell', [a.x, a.y + 1.4, a.z], kind === 'slam' ? 1 : a.size);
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
    if (m.state.market ?? this.resting) return true;
    return m.world.def.zombieStations.some((s) => Math.hypot(me.x - s.x, me.z - s.z) < COUNTER && Math.abs(me.y - s.y) < 2.5);
  }
  private buyer(): Buyer {
    const { me, match: m, guns } = this;
    const { slot } = guns;
    const gun = me.gunWares.get(slot.id) ?? {};
    const full = slot.stats.magSize * (1 + slot.stats.base.reserveMags);
    return {
      points: me.points,
      round: m.state.round,
      wares: { ...machinePerks(me), ...me.wares },
      gun: { ...gun, overclock: Math.max(gun.overclock ?? 0, slot.tier) },
      team: m.state.team ?? {},
      weapon: slot.id,
      guns: guns.slots.map((s) => s.id),
      rebate: startOf(me.kit?.shop).rebate,
      ammo: (slot.mag + slot.reserve) / full,
      kits: me.wares.phoenix ?? 0,
      armour: me.armour ?? 0,
    };
  }
  stall(): MarketView {
    const st = this.match.state;
    const b = this.buyer();
    const all = offers(b);
    return {
      points: b.points,
      wait: this.resting ? st.waitNext! : 0,
      round: st.round,
      left: st.left ?? 0,
      ready: { me: !!st.ready?.includes(this.me.id), n: st.ready?.length ?? 0, of: this.match.people().length },
      weapon: b.weapon,
      offers: all,
      best: suggest(all, b),
    };
  }
  private books(dt: number): void {
    const { me } = this;
    const st = this.match.state;
    if (me.points > this.account) this.earned += me.points - this.account;
    this.account = me.points;
    const c = st.contract;
    const key = c ? `${st.round}${c.key}` : '';
    this.decided.t -= dt;
    if (c && (c.done || c.failed) && this.decided.key !== key) {
      this.decided = { key, t: CONTRACT_REST };
      if (c.done) {
        this.tally.contracts++;
        if (c.prize > (this.contract?.prize ?? 0)) this.contract = { key: c.key, prize: c.prize };
        this.hud.banner(t('ct_done'), 'good', t('cost', { n: `+${fmt(c.prize)}` }));
        this.stage.audio.ui('level');
      }
    }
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
    const b = this.buyer();
    // Goods first by what was put into them, so the page starts with what made the run
    const built = GOODS.filter((g) => !g.spent)
      .map((g) => ({ id: g.id as WareId, level: (g.team ? b.team : g.gun ? {} : b.wares)[g.id] ?? 0 }))
      .concat(this.guns.slots.map((s) => ({ id: `gun_${s.id}` as WareId, level: Math.max(s.tier, me.gunWares.get(s.id)?.overclock ?? 0) })))
      .filter((x) => x.level > 0)
      .sort((x, y) => Number(y.id.startsWith('gun_')) - Number(x.id.startsWith('gun_')) || y.level - x.level);
    return { round: m.state.round, tally: this.sum(escaped), earned: this.earned, built, contract: this.contract };
  }

  // ---- events ---------------------------------------------------------------------

  /** Returns true when nothing else has to happen. */
  on(e: SimEvent): boolean {
    const { hud, me, match: m } = this;
    const { night, audio } = this.stage;
    switch (e.t) {
      case 'kill':
        if (m.actors.get(e.id)?.zombie === 'boss') this.tally.bosses++;
        return false;
      case 'ware':
        if (e.id === me.id) {
          audio.ui('buy');
          this.onWare?.(e.ware);
        }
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
        if (at < 0 || e.cost <= 0) return false;
        const s = m.world.def.zombieStations[at];
        const p: Vec3 = [s.x, s.y + 1, s.z];
        if (s.kind === 'arsenal') audio.station('open', p);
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
        if (!e.by) night.splinter(b.x, b.y + 0.3 + e.n * 0.2, b.z);
        return false;
      }
      case 'boom':
        if (e.kind === 'slam') night.wave(e.p, SLAM.radius, SLAM.speed, WARN);
        if (e.kind === 'nuke') night.wave(e.p, 40, 30, 0xffe2b0);
        return false;
    }
    return false;
  }
  private station(id: string, what: string): number {
    const a = this.match.actors.get(id);
    if (!a) return -1;
    return this.match.world.def.zombieStations.findIndex((s) => s.kind === what && Math.hypot(a.x - s.x, a.z - s.z) < 4);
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
          special
        );
        this.fresh = true;
        night.round();
        audio.night(e.name === 'boss' ? 'boss' : 'start');
        return true;
      }
      case 'clear':
        hud.banner(t('b_clear'));
        audio.night('end');
        return true;
      case 'quest_done':
        hud.banner(t('b_quest_done'), 'good');
        audio.night('job');
        return true;
      case 'boss':
        hud.banner(t('b_boss'), 'bad');
        audio.night('boss');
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
    this.stage.night.update(dt, m, this.me, this.guns.slot.tier);
    this.books(dt);
    if (this.fresh) {
      this.fresh = false;
      this.onRound?.();
    }
    let near = 0;
    this.bosses.length = 0;
    for (const a of m.actors.values()) {
      if (a.kind !== 'zombie' || !a.alive) continue;
      if (a.zombie === 'boss') this.bosses.push(a);
      if (Math.hypot(a.x - this.me.x, a.z - this.me.z) < 18) near++;
    }
    const pause = (m.state.waitNext ?? 0) > 0;
    const goal = pause || m.state.phase !== 'live' ? 0.08 : this.bosses.length ? 1 : 0.3 + clamp(near / 12, 0, 1) * 0.6;
    this.mood = damp(this.mood, goal, goal > this.mood ? 1.6 : 0.6, dt);
  }

  show(keys: { market: string; next: string }, aimed: Actor | null): void {
    const { me, match: m } = this;
    const st = m.state;
    const fx = st.effects;
    const rest = this.resting;
    const own = { ...machinePerks(me), ...me.wares };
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
        c && (!(c.done || c.failed) || this.decided.t > 0)
          ? {
              name: tx(`ct_${c.key}`),
              k: c.k,
              need: c.need,
              prize: c.prize,
              state: c.done ? 'done' : c.failed ? 'failed' : '',
            }
          : null,
      effects: [],
      perks: GOODS.flatMap((g) => {
        const level = g.shelf === 'perks' ? (own[g.id] ?? 0) : 0;
        return level > 0 ? [{ id: g.id, level, max: g.max ?? level }] : [];
      }),
      armour: me.armour ?? 0,
      kits: me.wares.phoenix ?? 0,
      mates: m
        .people()
        .filter((a) => a !== me)
        .map((a) => ({ name: a.name, points: a.points, state: a.downed ? 'down' : a.alive ? '' : 'gone' })),
      bosses: this.bosses.map((b) => ({ name: bossName(b), k: clamp(b.hp / b.maxHp, 0, 1) })),
      choice: leaving ? { shift: (st.shift ?? 0) + 2, pay: ((st.shift ?? 0) + 1) * SHIFT_PAY, k: q.k, key: keys.next, rest } : null,
      aimed: aimed?.zombie ? traitsOf(aimed) : [],
    };
    if (fx && fx.double > 0) v.effects.push({ id: 'double', t: fx.double, k: fx.double / DOUBLE });
    if (fx && fx.instakill > 0) v.effects.push({ id: 'instakill', t: fx.instakill, k: fx.instakill / INSTAKILL });
    this.hud.night(v);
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
      if (box.t < BOX_ROLL) return { key, label: t('box_roll'), k: 0, note: '' };
      return { key, label: t('box_take', { name: gunName(box.w) }), k: 0, color };
    }
    if (s.kind === 'overclock') {
      const { slot } = guns;
      if (slot.tier >= 3) return { key, label: gunName(slot.id), k: 0, note: t('deny_max') };
      return pay(t('tier_next', { name: gunName(slot.id), n: slot.tier + 1 }), priceOf(s.kind, slot.tier), color);
    }
    if (s.kind.startsWith('perk_') && me.perks.has(s.kind.slice(5) as 'run')) return { key, label, k: 0, note: t('deny_owned') };
    return pay(label, priceOf(s.kind, guns.slot.tier), color);
  }

  /** Machines on the radar, in their own colours. */
  blips(y: number): Blip[] {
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

/** The four machines on the maps sell the first level of the same perks. */
function machinePerks(a: Actor): Partial<Record<GoodId, number>> {
  const out: Partial<Record<GoodId, number>> = {};
  for (const g of GOODS) if (g.id.startsWith('perk_') && a.perks.has(g.id.slice(5) as 'run')) out[g.id] = 1;
  return out;
}
const traitsOf = (a: Actor): string[] => a.traits ?? [];
const bossName = (a: Actor): string => [tx(`z_${a.zombie}`), ...traitsOf(a).map((x) => tx(`tr_${x}`))].join(', ');
