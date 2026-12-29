import type { PickPerk, Stance, StreakId, WeaponId } from '../core/types';
import type { Bow, Trials } from '../weapons/BowDefs';
import type { Kit } from '../weapons/Kit';
import type { Wares } from '../modes/goods';
import { NO_TEAM } from './events';

export type ActorKind = 'player' | 'bot' | 'zombie';
export type ZombieKind = 'walker' | 'runner' | 'brute' | 'spitter' | 'bomber' | 'screamer' | 'shield' | 'leaper' | 'boss';
/** What makes an elite. The order is the one in which they travel over the network, so new ones go to the end. */
export const TRAITS = ['armoured', 'burning', 'frozen', 'split', 'warden', 'healer'] as const;
export type Trait = (typeof TRAITS)[number];
/** 0 slams the floor, 1 throws rubble, 2 charges, 3 calls others behind a shield. */
export type BossKind = 0 | 1 | 2 | 3;
/**
 * What a zombie is busy with. A swing lands when `attackT` has run down to `HIT_AT`.
 * `scream`, `crouch`, `throw`, `aim`, `call` and `grasp` announce something, `leap` and `charge` are the thing itself.
 */
export type Doing =
  'swing' | 'slam' | 'fuse' | 'rise' | 'board' | 'scream' | 'crouch' | 'leap' | 'throw' | 'aim' | 'charge' | 'stun' | 'call' | 'grasp';
/** Sixteen at most, their index travels in four bits. */
export const DOING: (Doing | null)[] = [
  null,
  'swing',
  'slam',
  'fuse',
  'rise',
  'board',
  'scream',
  'crouch',
  'leap',
  'throw',
  'aim',
  'charge',
  'stun',
  'call',
  'grasp',
];
export const HIT_AT = 0.36;
/** The night shift sells plates and tempo, classes bring the others. */
export type PerkId = 'plates' | 'tempo' | PickPerk;

/** Steps of the past that are kept: half a second, enough for a shot over a slow line. */
const HIST = 64;

/** One fighter. Rules, bots, net code and graphics all read the same object. */
export class Actor {
  public name: string;
  public team = NO_TEAM;
  public x = 0;
  public y = 0;
  public z = 0;
  public vx = 0;
  public vy = 0;
  public vz = 0;
  public yaw = 0;
  public pitch = 0;
  public stance: Stance = 'stand';
  public height = 1.8;
  public grounded = true;
  public ads = false;
  public reloading = false;

  public hp = 100;
  public maxHp = 100;
  public alive = false;
  public downed = false;
  /** Gets up without help when the timer ends: the second chance of the last one standing. */
  public second = false;
  /** Seconds until a downed player dies, or until a dead one returns. */
  public timer = 0;
  public shield = 0;
  public sinceHurt = 99;
  public sinceShot = 99;
  /** Enemies see the actor on the radar while above zero. */
  public marked = 0;

  public weapon: WeaponId = 'argon';
  public tier = 0;
  public suppressed = false;
  public scoped = false;

  public kills = 0;
  public deaths = 0;
  public assists = 0;
  public headshots = 0;
  public shots = 0;
  public hits = 0;
  public damage = 0;
  public score = 0;
  public streak = 0;
  public level = 0;
  public points = 0;
  public perks = new Set<PerkId>();
  /** Night shift: what was bought at the market, with its level. Goods for one gun are in `gunWares`. */
  public wares: Wares = {};
  public gunWares = new Map<WeaponId, Wares>();
  /** Night shift: guns this player carries, with the paint of those out of the box. Empty in all other modes. */
  public guns: { id: WeaponId; skin?: number }[] = [];
  /** Night shift: the bow this player put together, and parts that are not on it yet. */
  public bow: Bow | null = null;
  public parts: Partial<Bow> = {};
  /** How far this player is with each feather, in the order of FEATHERS. */
  public trials: Trials = [0, 0, 0];
  /** Padding that takes most of a hit until it is used up. */
  public armour = 0;
  /** Times this player still gets up without help. */
  public phoenix = 0;
  /** Scorestreaks bought and not called yet, in the order they were bought. */
  public calls: Partial<Record<StreakId, number>> = {};
  /** Counts every change of what was bought, so that the net sends it only then. */
  public rev = 0;
  /** Class of this life. Null until the first one is known. */
  public kit: Kit | null = null;
  /** Class for the next life. */
  public next: Kit | null = null;
  /** Lethal and tactical throwables left. */
  public grenades = 1;
  public tacticals = 1;
  /** Points without a death, and the scorestreaks that wait, in the order of the class. */
  public run = 0;
  public bank = [0, 0, 0];
  /** Seconds left of overdrive, stim speed, blindness and the last strike. */
  public over = 0;
  public haste = 0;
  public blind = 0;
  public swingT = 0;
  /** Runs after a cut: the next one is a follow-up. */
  public cutT = 0;
  /** Skin of the gun in the hands as the host told it, see `paintOf`. */
  public paint = 0;
  /** Holds the knife instead of the gun. */
  public blade = false;
  public ghost = false;
  public damagedBy = new Map<string, { dmg: number; t: number }>();

  /** Night shift only. */
  public zombie: ZombieKind | null = null;
  public armLost = false;
  public crawl = false;
  public attackT = 0;
  public doing: Doing | null = null;
  public size = 1;
  public traits: Trait[] = [];
  public boss: BossKind = 0;
  /** What is left of a riot shield or of the dome of a boss, and of armour plates, 0 to 1. */
  public guard = 0;
  public plate = 0;
  /** Players: seconds left of walking slower after the touch of something frozen. */
  public chill = 0;
  /** Zombies: how much slower frost rounds make them, 0 to 1, and for how many seconds. */
  public frost = 0;
  public frostT = 0;
  /** Zombies: seconds left as glass, see `Wonders`. */
  public glass = 0;

  private hist = new Float64Array(HIST * 5);
  private histN = 0;

  constructor(
    public id: string,
    public kind: ActorKind,
    name = id
  ) {
    this.name = name;
  }
  get eyeY(): number {
    return this.y + this.height * 0.9;
  }
  get mobile(): boolean {
    return this.alive && !this.downed;
  }
  /** Puts on the class chosen last. Earned scorestreaks stay if the new class has them too. */
  wear(kit = this.next): void {
    this.next = null;
    if (!kit) return;
    const old = this.kit?.streaks ?? [];
    this.bank = kit.streaks.map((s) => this.bank[old.indexOf(s)] ?? 0);
    this.kit = kit;
  }
  revive(x: number, y: number, z: number, yaw: number): void {
    this.x = x;
    this.y = y;
    this.z = z;
    this.vx = this.vy = this.vz = 0;
    this.yaw = yaw;
    this.pitch = 0;
    this.stance = 'stand';
    this.height = 1.8;
    this.hp = this.maxHp;
    this.alive = true;
    this.downed = false;
    this.sinceHurt = 99;
    this.damagedBy.clear();
    this.histN = 0;
  }

  record(t: number): void {
    const o = (this.histN++ % HIST) * 5;
    this.hist[o] = t;
    this.hist[o + 1] = this.x;
    this.hist[o + 2] = this.y;
    this.hist[o + 3] = this.z;
    this.hist[o + 4] = this.height;
  }
  /** Position at an earlier time, so shots are judged by what the shooter saw. */
  at(t: number, out: { x: number; y: number; z: number; h: number }): void {
    out.x = this.x;
    out.y = this.y;
    out.z = this.z;
    out.h = this.height;
    const n = Math.min(this.histN, HIST);
    let nx = this.x;
    let ny = this.y;
    let nz = this.z;
    let nt = Infinity;
    for (let i = 1; i <= n; i++) {
      const o = ((this.histN - i) % HIST) * 5;
      const ht = this.hist[o];
      if (ht <= t) {
        const k = nt === Infinity ? 0 : (t - ht) / Math.max(1e-6, nt - ht);
        out.x = this.hist[o + 1] + (nx - this.hist[o + 1]) * k;
        out.y = this.hist[o + 2] + (ny - this.hist[o + 2]) * k;
        out.z = this.hist[o + 3] + (nz - this.hist[o + 3]) * k;
        out.h = this.hist[o + 4];
        return;
      }
      nt = ht;
      nx = this.hist[o + 1];
      ny = this.hist[o + 2];
      nz = this.hist[o + 3];
    }
    if (n > 0) {
      out.x = nx;
      out.y = ny;
      out.z = nz;
    }
  }
}

/** Skin of the gun somebody holds: from the weapon box, from their class, or as the host told it. */
export const paintOf = (a: Actor): number =>
  a.guns.find((g) => g.id === a.weapon)?.skin ?? a.kit?.guns.find((g) => g.id === a.weapon)?.skin ?? a.paint;
