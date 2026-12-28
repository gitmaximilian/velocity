import { t, tx } from '../i18n';
import { MAX_PLANKS } from '../maps/World';
import { BOX_ROLL, priceOf, USE_RANGE } from '../modes/night';
import type { Actor } from '../sim/Actor';
import type { SimEvent } from '../sim/events';
import { SLAM } from '../sim/Horde';
import type { Match } from '../sim/Match';
import type { Hud, NightHud, Prompt } from '../ui/Hud';
import { gunName } from '../ui/icons';
import type { Blip } from '../ui/Radar';
import type { Stage } from '../view/Stage';
import { cssColor, STATION_COLOR } from '../view/Stations';
import type { WeaponSystem } from '../weapons/WeaponSystem';
import { clamp, damp } from './Rng';
import type { Vec3 } from './types';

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

/**
 * The night shift as this player sees and hears it. The rules live in modes/night, everything shared by all modes in Play;
 * here is what only this mode has: rounds, machines, drops, warnings, boss.
 */
export class NightDesk {
  private drops = new Map<number, Vec3>();
  private boss: Actor | null = null;
  private downMax = 1;
  /** What the music should do, 0..1. */
  public mood = 0.2;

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
    night.onWarn = (kind, a) => audio.zombie(OMEN[kind], [a.x, a.y + 1.4, a.z], a.zombie === 'boss' ? 1 : a.size);
    night.onBox = (what, at) => audio.station(what, at);
  }

  /** Returns true when nothing else has to happen. */
  on(e: SimEvent): boolean {
    const { hud, me, match: m } = this;
    const { night, audio } = this.stage;
    switch (e.t) {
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
        hud.wave(e.n ?? 1, !e.name ? '' : special ? tx(`b_${e.name}`) : tx(`mu_${e.name}`), special ? 'bad' : '');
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

  view(dt: number): void {
    const m = this.match;
    this.stage.night.update(dt, m, this.me, this.guns.slot.tier);
    let near = 0;
    this.boss = null;
    for (const a of m.actors.values()) {
      if (a.kind !== 'zombie' || !a.alive) continue;
      if (a.zombie === 'boss') this.boss = a;
      if (Math.hypot(a.x - this.me.x, a.z - this.me.z) < 18) near++;
    }
    const pause = (m.state.waitNext ?? 0) > 0;
    const goal = pause || m.state.phase !== 'live' ? 0.08 : this.boss ? 1 : 0.3 + clamp(near / 12, 0, 1) * 0.6;
    this.mood = damp(this.mood, goal, goal > this.mood ? 1.6 : 0.6, dt);
  }

  show(): void {
    const { me, match: m } = this;
    const st = m.state;
    const fx = st.effects;
    const wait = st.waitNext ?? 0;
    const v: NightHud = {
      round: st.round,
      sub: !st.round ? '' : wait > 0.1 ? t('next_wave', { n: Math.ceil(wait) }) : t('left', { n: st.left ?? 0 }),
      rule: st.mutator && wait <= 0.1 ? tx(`mu_${st.mutator}`) : '',
      effects: [],
      perks: [...me.perks].map((id) => ({ id, color: cssColor(STATION_COLOR[`perk_${id}` as 'perk_run'] ?? 0xf5f7f8) })),
      mates: m
        .people()
        .filter((a) => a !== me)
        .map((a) => ({ name: a.name, points: a.points, state: a.downed ? 'down' : a.alive ? '' : 'gone' })),
      boss: this.boss?.alive ? clamp(this.boss.hp / this.boss.maxHp, 0, 1) : null,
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
