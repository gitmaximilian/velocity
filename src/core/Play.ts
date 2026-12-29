import { PULSE } from '../view/Pulse';
import { KNIVES, paintKnife } from '../view/Knife';
import { lifeHit, lifeShot, lifeTick } from '../view/SkinLife';
import * as THREE from 'three';
import { FEET, type CaptionKey } from '../audio/Audio';
import { fmt, t, tx } from '../i18n';
import { ShootingRange } from '../modes/range';
import { createMode } from '../modes';
import { Course, MISS_PENALTY } from '../modes/course';
import { STREAK_COST } from '../weapons/Kit';
import type { AmmoMod, WareId } from '../modes/goods';
import { GUST, isBow } from '../weapons/BowDefs';
import { isWonder, WONDER_DEFS, WONDER_IDS } from '../weapons/WonderDefs';
import { Ride } from '../player/Ride';
import { gunName } from '../ui/icons';
import { BOX_GUNS, boxSkin, CHAIN } from '../modes/night';
import { headStart } from '../modes/nightMarket';
import { airJumps, fireRate, handSpeed, loot, paceOf, tierOf } from '../modes/nightPerks';
import { CHILL } from '../sim/Tricks';
import { Tutorial, type TutorialState } from '../modes/tutorial';
import { Blade } from '../weapons/Blade';
import { LIGHT_CUT, MELEE_RANGE } from '../sim/Arsenal';
import { lens, type LensKind } from '../view/Lens';
import { MAGNIFIED } from '../weapons/AttachmentDefs';
import { COURSE } from '../maps/mapAcademy';
import type { Session } from '../net/Session';
import { CameraRig, vertical } from '../player/CameraRig';
import { PlayerController } from '../player/PlayerController';
import { Actor } from '../sim/Actor';
import { scatter, trace } from '../sim/Combat';
import type { BoomKind, SimEvent } from '../sim/events';
import { Match } from '../sim/Match';
import type { BoardRow, Hud, Mark, Prompt, ScoreLine } from '../ui/Hud';
import { keyFor } from '../ui/keys';
import type { Blip } from '../ui/Radar';
import { Replay } from '../view/Replay';
import type { Stage } from '../view/Stage';
import { free } from '../view/Supports';
import { prepareFighters } from '../view/Fighter';
import { tierShown } from '../weapons/Gunsmith';
import { isMagic, LADDER, WEAPON_DEFS } from '../weapons/WeaponDefs';
import { makeSlot, WeaponSystem, type Shot, type WeaponSlot } from '../weapons/WeaponSystem';
import { Between } from './Between';
import { lastRounds, Hops, Stop } from './Feel';
import type { Action, InputManager } from './InputManager';
import { NightDesk, type NightReport } from './NightDesk';
import type { MarketView } from '../ui/Market';
import { type MatchResult, outfitOf } from './Progression';
import { clamp, damp, lerp, wrapAngle } from './Rng';
import type { Rival } from './runLink';
import { headOf, type Shop } from './Workshop';
import { classOf, kitOf, type Loadout, type Progress, type Settings } from './Storage';
import { TEAM_MODES, type MatchConfig, type StreakId, type Surface, type ThrowId, type Vec3, type WeaponId } from './types';

const STEP = 1 / 120;
const RAD_PER_COUNT = 0.0022;
const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

export interface PlayDeps {
  stage: Stage;
  input: InputManager;
  hud: Hud;
  settings: Settings;
  loadout: Loadout;
  progress: Progress;
  cfg: MatchConfig;
  session: Session | null;
  /** Seed of the course of the day, otherwise the normal course. */
  daily: number | null;
  /** Run from a link, shown as the ghost. */
  rival: Rival | null;
  onOver: (r: PlayResult) => void;
  /** Levels of the own workshop. */
  shop?: Shop;
  /** Night shift: a new round begins, the moment to save a run. */
  onRound?: () => void;
  /** This player was hit. */
  onHurt?: () => void;
}
export interface PlayResult extends MatchResult {
  winner: string | number | null;
  draw: boolean;
  escaped: boolean;
  time: number | null;
  best: boolean;
  ghost: number[] | null;
  /** Path of this run, best or not. */
  run: number[] | null;
  night: NightReport | null;
}
interface Dmg {
  id: string;
  p: Vec3;
  n: number;
  head: boolean;
  age: number;
}

/** One running match as this player sees it. Rules live in the match, everything on screen starts here. */
export class Play {
  public readonly match: Match;
  public readonly me: Actor;
  public readonly player = new PlayerController();
  public readonly guns = new WeaponSystem();
  public readonly rig: CameraRig;
  public paused = false;
  public done = false;
  /** The loadout screen lies on top. */
  public covered = false;
  public course: Course | null = null;
  public tutorial: Tutorial | null = null;
  private replay = new Replay();
  private acc = 0;
  /** Draws everybody and everything between two steps, like the own eye. */
  private between = new Between();
  private time = 0;
  private spawned = false;
  private deadT = 0;
  private killer: { id: string; name: string; w: string } | null = null;
  private nemesis = '';
  private camReplay = false;
  private watch = '';
  private overT = -1;
  private stop = new Stop();
  private lastKill = -9;
  private hops = new Hops();
  private prevAds = false;
  private stepD = 0;
  private others = new Map<string, number>();
  private blur = 0;
  private hurtFx = 0;
  private dmg: Dmg[] = [];
  private pings: { id: string; p: Vec3; foe: boolean; t: number; name: string }[] = [];
  private multi = 0;
  private multiT = 0;
  private boardT = 0;
  private groanT = 1;
  private heat = 0;
  private useDown = false;
  /** Pressed since the last step. */
  private useTap = false;
  private hud: Hud;
  private stage: Stage;
  private ghost: { a: Actor; path: number[] } | null = null;
  private tut: TutorialState | null = null;
  private stats = { slide: 0, air: 0, best: 0, weapons: {} as Partial<Record<WeaponId, number>>, heads: 0, live: 0 };
  private v = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private f = new THREE.Vector3();
  private lastLook = { x: 0, y: 0 };
  private onceFrame = new Set<Action>();
  private preShot = 0;
  /** Hands are throwing or striking, seconds left. */
  private busy = 0;
  /** Who carries a sticky charge of ours. */
  private stuckTo = '';
  private pendingGear = false;
  /** Something in reach waits for the use key. */
  private usable = false;
  /** Only in the night shift. */
  private desk: NightDesk | null = null;
  private ride = new Ride();

  constructor(private d: PlayDeps) {
    this.stage = d.stage;
    this.hud = d.hud;
    this.stage.hands.outfit = outfitOf(this.d.progress);
    this.stage.hands.cue = (s) => (s === 'knife' ? d.stage.audio.knife() : d.stage.audio.reload(s, null, this.guns.slot.id, 0.55));
    this.rig = new CameraRig(d.stage.camera);
    const ses = d.session;
    const authority = !ses || ses.isHost;
    this.match = new Match(d.cfg, d.stage.world, createMode(d.cfg.mode), authority, (e) => {
      ses?.event(e);
      this.guard(() => this.on(e));
    });
    const id = ses?.id ?? 'me';
    this.me = this.match.addPlayer(id, d.settings.playerName, kitOf(classOf(d.loadout), d.shop, d.progress.skins, d.loadout.night));
    if (authority && ses) for (const m of ses.people) if (m.id !== id) this.match.addPlayer(m.id, m.name, ses.kitOf(m.id));
    if (ses) {
      this.between.elsewhere = (a) => ses.shown(a);
      ses.onEvent = (e) => this.guard(() => this.on(e));
      ses.onPlace = (p) => {
        this.player.position.set(...p);
        this.player.prevPosition.copy(this.player.position);
      };
    }
    if (d.cfg.mode === 'parcours') this.startCourse();
    if (d.cfg.mode === 'tutorial') {
      this.tutorial = new Tutorial();
      this.course = new Course(d.stage.world.def, null, null, null);
      this.tut = {
        x: 0,
        y: 0,
        z: 0,
        stance: 'stand',
        turned: 0,
        hits: 0,
        reloaded: false,
        slot: 0,
        boom: null,
        evaded: false,
        slideHops: 0,
        kicks: 0,
        chain: 0,
        kmh: 0,
      };
      d.stage.props.course(this.course);
    }
    this.wire();
    this.equip();
    this.hud.reset();
    this.hud.radar.load(d.stage.world);
    this.hud.show(true);
    d.stage.props.load(this.match);
    if (d.cfg.mode === 'zombies') {
      this.desk = new NightDesk(d.stage, this.hud, this.match, this.me, this.guns, d.settings.reducedMotion, d.progress);
      this.desk.onRound = () => d.onRound?.();
    }
    if (this.course) d.stage.props.course(this.course);
  }
  /** Host and solo: puts everyone on the map. Guests wait for the first events. */
  begin(): void {
    this.match.begin();
  }
  /** A new night shift begins with what everybody built in the own workshop. Prices and breaks follow the host's. */
  openShift(): void {
    const { match: m, me } = this;
    if (!this.desk || !m.authority) return;
    for (const a of [...m.people().filter((x) => x !== me), me])
      headStart(
        m,
        a,
        headOf(a.kit?.shop, (n) => m.rng.int(n))
      );
  }
  /** Builds and draws everything once behind the loading screen, so that nothing has to be made in the middle of a fight. */
  async prime(): Promise<void> {
    const { mode } = this.d.cfg;
    const night = mode === 'zombies';
    await prepareFighters(night, this.stage.cast.fine);
    // Modes that hand out guns may bring any of them
    const more = mode === 'gunladder' ? LADDER.map((id) => makeSlot(id, undefined)) : [];
    const extra = this.stage.hands.prepare([...this.guns.slots, ...more], (id) => this.d.progress.skins[id] ?? 0);
    // The weapon box only hands out guns that are fixed before the first round
    if (night)
      this.stage.hands.prepare(
        BOX_GUNS.map((id) => makeSlot(id)),
        (k) => boxSkin(this.d.cfg.seed, k)
      );
    // Their materials are the same as those of every gun, only the shapes are new
    if (night)
      extra.push(
        ...this.stage.hands.prepare(
          WONDER_IDS.map((id) => makeSlot(id)),
          () => 0
        )
      );
    // Only a map with owls has the bow
    if (night && this.stage.def?.owls?.length)
      extra.push(...this.stage.hands.prepare([makeSlot('nocturne')], () => 0), ...this.stage.owls.samples());
    this.guard(() => this.view(0, 0));
    const { supports, cast } = this.stage;
    const units = supports.samples();
    await this.stage.warm([...extra, ...units, ...(night ? this.stage.night.samples() : []), ...cast.samples(night)]);
    units.forEach(free);
  }
  private startCourse(): void {
    const { cfg, daily, progress, stage, rival } = this.d;
    const m = progress.maps[cfg.mapId];
    const best = daily !== null ? (progress.dailyRun.day === daily ? progress.dailyRun.time : null) : (m?.parcours ?? null);
    const path = rival?.path ?? (daily === null ? (m?.ghost ?? null) : null);
    this.course = new Course(stage.world.def, daily, best, path);
    this.setGhost(path);
  }
  private setGhost(path: number[] | null): void {
    if (!path?.length) return;
    const a = new Actor('ghost', 'player', this.d.rival?.name ?? t('run_ghost'));
    a.team = 0;
    a.alive = false;
    this.ghost = { a, path };
  }

  private get range(): ShootingRange | null {
    return this.match.mode instanceof ShootingRange ? this.match.mode : null;
  }

  // ---- setup ------------------------------------------------------------------

  private wire(): void {
    const a = this.stage.audio;
    const p = this.player;
    const at = (): Vec3 => [p.position.x, p.position.y, p.position.z];
    p.onJump = () => {
      a.move('jump');
      a.hop(this.hops.jump(this.stage.time, p.currentSpeedKmh));
    };
    p.onAirJump = () => {
      a.move('jump', 1.3);
      this.stage.fx.dust(...at(), 5, 0xdfe6ea);
    };
    p.onSlideStart = () => {
      a.move('land', 0.4);
      this.stage.fx.dust(...at(), 3);
    };
    p.onDiveStart = () => a.move('dive');
    p.onEvade = () => {
      a.move('evade');
      if (this.tut) this.tut.evaded = true;
    };
    p.onLand = (k) => {
      a.move('land', k);
      this.stage.hands.onLand(k);
      if (k > 0.5) {
        this.rig.shake(k * 0.18);
        this.stage.fx.dust(...at(), 4);
      }
    };
    this.ride.onStart = () => {
      a.wonder('ride', null);
      this.rig.shake(0.05);
    };
    this.ride.onThrow = (q) => {
      a.wonder('throw', null);
      this.stage.fx.dust(q[0], q[1] + 0.2, q[2], 8, 0xbff5ec);
    };
    p.onFallOutOfWorld = () => this.fell();
    const g = this.guns;
    g.onChange = (s) => this.held(s);
    g.onReloadStage = (s) => {
      if (s === 'cancel') return;
      a.reload(s, null, g.slot.id);
      if (s === 'seat') {
        this.rig.shake(0.05);
        if (this.tut) this.tut.reloaded = true;
      }
    };
    g.onDry = () => {
      a.dry();
      if (g.slot.reserve <= 0) this.hud.banner(t('no_ammo'), 'bad');
    };
    a.onCaption = (k: CaptionKey, from) => {
      if (!this.d.settings.subtitles) return;
      let side = '';
      if (from) {
        const c = this.stage.camera.position;
        const ang = wrapAngle(Math.atan2(-(from[0] - c.x), -(from[2] - c.z)) - this.stage.camera.rotation.y);
        if (Math.hypot(from[0] - c.x, from[2] - c.z) > 1.5) side = ang > 0.5 && ang < 2.6 ? '‹ ' : ang < -0.5 && ang > -2.6 ? ' ›' : '';
      }
      const s = tx(`cap_${k}`);
      this.hud.caption(side === '‹ ' ? side + s : s + side);
    };
  }
  private equip(): void {
    const night = this.d.cfg.mode === 'zombies';
    const l = night ? this.d.loadout.night : classOf(this.d.loadout);
    // A copy: what the class editor changes during a life counts with the guns, not before
    this.stage.hands.pick = { ...l.knife };
    if (this.d.cfg.mode === 'gunladder') this.guns.equip([LADDER[Math.min(this.me.level, LADDER.length - 1)]], {});
    else if (this.me.guns.length) {
      // The night shift keeps what was bought, all of it with standard parts
      const own = this.me.guns;
      this.guns.equip(
        own.map((g) => g.id),
        {}
      );
      own.forEach((g, i) => (this.guns.slots[i].skin = g.skin));
      this.tiers();
      this.guns.refill();
      this.guns.string(this.me.bow);
      this.held(this.guns.slot);
    } else this.guns.equip(night ? [l.secondary] : [l.primary, l.secondary], l.book);
  }
  /** Night shift: the tier of a gun is what its owner paid for. */
  private tiers(): void {
    for (const s of this.guns.slots) s.tier = tierOf(this.me, s.id);
  }
  /** Orders something from the market. The answer comes as an event: `ware` or `deny`. */
  buy(ware: WareId): void {
    if (this.match.authority) this.match.mode.buy?.(this.match, this.me, ware);
    else this.d.session?.buy(ware);
  }
  /** The loadout screen was used during the match. */
  gearChanged(): void {
    if (this.d.cfg.mode === 'gunladder' || this.d.cfg.mode === 'zombies') return;
    this.me.next = kitOf(classOf(this.d.loadout), undefined, this.d.progress.skins);
    if (this.course || this.match.canSuit(this.me)) {
      this.match.suit(this.me);
      this.equip();
    } else {
      this.pendingGear = true;
      // Now, while a menu or the death screen is open, and not at the start of the next life
      const { kind, skin } = classOf(this.d.loadout).knife;
      paintKnife(kind, skin);
    }
  }
  private held(s: WeaponSlot): void {
    // The guns of the box wear no paint
    this.stage.hands.equip(s, isMagic(s.id) ? 0 : (s.skin ?? this.d.progress.skins[s.id] ?? 0));
    this.stage.audio.swap();
    this.sync();
  }
  private fell(): void {
    if (!this.me.alive) return;
    if (this.course) {
      const n = this.course.rings[Math.max(0, this.course.next - 1)];
      const s = this.stage.world.def.playerSpawns[0];
      if (this.course.running && n) this.player.spawn(n[0], n[1] - 0.8, n[2], this.player.yaw);
      else this.player.spawn(s.x, s.y, s.z, s.yaw);
      return;
    }
    if (this.match.authority) this.match.kill(this.me, null, 'fall', false, [0, -1, 0]);
    this.player.position.y = this.stage.world.col.killPlaneY + 1;
    this.player.velocity.set(0, 0, 0);
  }

  // ---- frame ------------------------------------------------------------------

  /** Whatever fails in a frame, the match goes on. Each error is reported once. */
  private guard(f: () => void): void {
    try {
      f();
    } catch (e) {
      const k = String(e);
      if (this.failed.has(k)) return;
      this.failed.add(k);
      console.error(e);
    }
  }
  private failed = new Set<string>();
  private hadKnife = false;
  private blade = new Blade();
  private wasDrawn = 0;

  frame(raw: number): void {
    const dt = Math.min(raw, 0.1);
    const { input, settings: s, session } = this.d;
    this.time += dt;
    input.poll();
    const live = this.me.alive && !this.replay.playing && !this.done;
    if (!this.paused) this.guard(() => this.actions());
    if (live && !this.paused) this.look(dt);
    else input.consumeLook();

    this.useDown = !this.paused && live && (input.isDown('use') || input.framePressed('use'));
    this.useTap ||= this.useDown && input.framePressed('use');
    // The clock of the room runs on, however long this picture took
    session?.update(raw, this.useDown);
    // Back in a running match the own figure may stand there already: nobody tells of a spawn that was before
    const there = session && !session.isHost && !this.spawned && this.me.alive ? session.standing : null;
    if (there && this.match.state.phase === 'live') this.guard(() => this.on({ t: 'spawn', id: this.me.id, ...there }));
    const frozen = this.paused && !session;
    const { match: m, me } = this;
    if (!frozen) {
      this.acc = Math.min(this.acc + dt * (this.overT >= 0 ? 0.35 : 1), 0.1);
      while (this.acc >= STEP) {
        this.acc -= STEP;
        this.guard(() => this.step(STEP));
      }
    }
    // From here on everybody stands where this picture shows them, also for the own shots
    this.between.show(m, this.alpha, STEP, frozen ? 0 : dt, me);
    if (!frozen) {
      if (live) this.guard(() => this.shoot(dt));
      this.sync();
      if (me.alive && this.spawned) this.between.self(me, this.v.lerpVectors(this.player.prevPosition, this.player.position, this.alpha));
    }
    const stop = this.stop.tick(dt);
    const vis = frozen ? 0 : stop && s.hitStop && !s.reducedMotion ? dt * 0.12 : this.overT >= 0 ? dt * 0.35 : dt;
    this.guard(() => this.view(dt, vis));
    this.guard(() => this.sounds(dt));
    this.guard(() => this.show(dt));
    this.between.hide(m);
    if (this.overT >= 0) {
      this.overT -= dt;
      if (this.overT < 0 && !this.done) this.end();
    }
  }

  /** How far the time is from the last step to the next. */
  private get alpha(): number {
    return clamp(this.acc / STEP, 0, 1);
  }

  /** Hidden tab: the match goes on for the others, without a picture. */
  background(dt: number): void {
    this.d.session?.update(dt, false);
    this.acc = Math.min(this.acc + dt, 0.5);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.step(STEP);
    }
    this.sync();
    if (this.overT >= 0 && !this.done && (this.overT -= dt) < 0) this.end();
  }

  private pulseAt = -99;
  private actions(): void {
    const { input, session, hud } = this.d;
    const p = (a: Action) => input.framePressed(a);
    if (p('ping') && this.me.alive) this.ping();
    if (session) (['chat1', 'chat2', 'chat3', 'chat4'] as const).forEach((c, i) => p(c) && session.say(i));
    if (p('grenade')) this.throwLethal();
    if (p('tactical')) this.useTactical();
    if (p('melee')) this.swing();
    if (p('pulse')) this.pulse();
    (['streak1', 'streak2', 'streak3'] as const).forEach((c, i) => p(c) && this.callStreak(i));
    // The same key opens doors and buys things, but only where there is something to use
    if (p('inspect') && this.me.alive && !this.usable) this.stage.hands.startInspect();
    if (p('skip')) {
      if (this.replay.playing) this.stopReplay();
      else if (this.desk) this.next();
      else if (this.tutorial && !this.tutorial.finished) this.tutorial.skip();
      else if (this.d.cfg.mode === 'parcours') this.restartRun();
      else if (this.range) this.range.reset(this.match);
    }
    if (!this.me.alive && !this.replay.playing && p('fire')) this.nextWatch();
    if (p('scores')) this.boardT = 0;
    if (!input.isDown('scores')) hud.board(null);
  }

  // ---- market of the night shift ------------------------------------------------

  get night(): NightDesk | null {
    return this.desk;
  }
  get canShop(): boolean {
    return !!this.desk?.canShop && !this.replay.playing && !this.done;
  }
  stall(): MarketView {
    return this.desk!.stall();
  }
  /** Ready for the next round, or not after all. */
  next(): void {
    const { match: m, me } = this;
    if (!this.desk?.resting) return;
    const on = !m.state.ready?.includes(me.id);
    if (m.authority) m.mode.ready?.(m, me, on);
    else this.d.session?.next(on);
    this.stage.audio.ui('click');
  }

  /** 0 right after a pulse, 1 when it is ready again. */
  private get pulseReady(): number {
    return clamp((this.match.clock - this.pulseAt) / PULSE.cooldown, 0, 1);
  }
  private pulse(): void {
    const c = this.match.clock;
    if (!this.me.alive || this.pulseReady < 1) return;
    this.pulseAt = c;
    const { x, y, z } = this.player.position;
    this.stage.cast.pulse(x, y, z);
    this.stage.audio.move('pulse', 1.3);
  }
  restartRun(): void {
    if (!this.course) return;
    this.course.restart();
    this.stage.props.course(this.course);
    const s = this.stage.world.def.playerSpawns[0];
    this.player.spawn(s.x, s.y, s.z, s.yaw);
    this.guns.refill();
    if (!this.d.rival) this.setGhost(this.course.ghost);
    this.done = false;
    this.overT = -1;
    this.finished = null;
  }

  private look(dt: number): void {
    const { input, settings: s } = this.d;
    const m = input.consumeLook();
    const scoped = MAGNIFIED.has(this.guns.stats.attachments.optic);
    const k = lerp(1, s.adsZoom ? (scoped ? s.scopeSensitivity : s.adsSensitivity) : s.adsSensitivity, this.guns.ads);
    const inv = s.invertY ? -1 : 1;
    let yaw = -m.dx * RAD_PER_COUNT * s.sensitivity * k;
    let pitch = -m.dy * RAD_PER_COUNT * s.sensitivity * k * inv;
    if (m.rx || m.ry || (input.device !== 'mouse' && s.aimAssist)) {
      const near = s.aimAssist ? this.assist() : null;
      const slow = near ? 0.55 : 1;
      yaw -= m.rx * 3.9 * s.padSensitivity * k * slow * dt;
      pitch -= m.ry * 2.6 * s.padSensitivity * k * slow * inv * dt;
      const busy = Math.hypot(input.moveX, input.moveY) > 0.2 || Math.abs(m.rx) + Math.abs(m.ry) > 0.05;
      if (near && busy) {
        yaw += clamp(near.yaw, -0.7 * dt, 0.7 * dt) * 0.6;
        pitch += clamp(near.pitch, -0.5 * dt, 0.5 * dt) * 0.5;
      }
    }
    this.lastLook = { x: yaw, y: pitch };
    this.player.look(yaw, pitch);
    if (this.tut) this.tut.turned += Math.abs(yaw) + Math.abs(pitch);
  }
  /** Angle to the closest visible opponent near the crosshair. */
  private assist(): { yaw: number; pitch: number } | null {
    const c = this.stage.camera.position;
    let best = 0.075;
    let out = null;
    for (const a of this.match.actors.values()) {
      if (!a.alive || !this.match.hostile(this.me, a)) continue;
      const dx = a.x - c.x;
      const dy = a.y + a.height * 0.68 - c.y;
      const dz = a.z - c.z;
      const d = Math.hypot(dx, dz);
      if (d > 45 || d < 0.5) continue;
      const y = wrapAngle(Math.atan2(-dx, -dz) - this.player.yaw);
      const p = Math.atan2(dy, d) - this.player.pitch;
      const off = Math.hypot(y, p);
      if (off < best + 0.3 / d && this.stage.world.col.canSee(c.x, c.y, c.z, a.x, a.y + a.height * 0.7, a.z)) {
        best = off;
        out = { yaw: y, pitch: p };
      }
    }
    return out;
  }

  private step(dt: number): void {
    const { input, settings: s } = this.d;
    const m = this.match;
    this.between.before(m, this.me);
    m.tick(dt);
    this.between.after(m, dt);
    if (m.authority && this.me.alive) {
      // A short press counts as well, however few steps fell into it
      m.use(this.me, this.useDown || this.useTap, dt);
      this.useTap = false;
    }
    input.beginStep(dt);
    if (!this.me.alive || !this.spawned) return;
    const wait = (m.state.phase === 'countdown' && m.state.countdown > 0) || this.paused || this.done;
    const p = this.player;
    const kicks = p.lastWallKickCount;
    const vaults = p.lastVaultCount;
    const vy = p.velocity.y;
    if (!wait && this.desk && this.ride.step(dt, p, input.isDown('jump'), this.stage.world.col, m.wonders.wires, m.wonders.whirls)) return;
    p.stepPhysics(dt, wait ? STILL : input, this.stage.world.col, {
      weaponSpeedMult: (this.guns.knife ? 1.2 : this.guns.stats.moveMult) * (this.me.chill > 0 ? CHILL.slow : 1),
      isAds: this.guns.ads > 0.4,
      endurance: this.me.perks.has('run'),
      overdrive: this.me.over > 0 || this.me.haste > 0,
      autoTacSprint: s.autoTacSprint,
      isDowned: this.me.downed,
      airJumps: airJumps(this.me),
      pace: paceOf(this.me),
    });
    if (p.lastWallKickCount > kicks) this.stage.audio.move('wall');
    if (p.lastVaultCount > vaults) this.stage.audio.move('vault');
    if (p.velocity.y - vy > 6 && p.velocity.y > 9) this.stage.audio.move('pad');
    if (this.course) this.course.update(dt, p.position.x, p.position.y, p.position.z, (e) => this.onCourse(e));
    if (this.me.y < this.stage.world.col.killPlaneY) this.fell();
  }

  /** Writes the player into the match, which is what rules, bots and others see. */
  private sync(): void {
    const a = this.me;
    const p = this.player;
    if (!this.guns.slots.length) return;
    const g = this.guns;
    if (a.alive && this.spawned) {
      a.x = p.position.x;
      a.y = p.position.y;
      a.z = p.position.z;
      a.vx = p.velocity.x;
      a.vy = p.velocity.y;
      a.vz = p.velocity.z;
      a.yaw = wrapAngle(p.yaw);
      a.pitch = p.pitch;
      if (!a.downed) a.stance = p.stance === 'downed' ? 'stand' : p.stance;
      a.height = p.currentHeight;
      a.grounded = p.grounded;
    }
    a.ads = g.ads > 0.5;
    a.reloading = g.reloading;
    a.blade = g.knife;
    if (this.d.cfg.mode !== 'gunladder' || !this.match.authority) a.weapon = g.slot.id;
    if (this.desk) this.tiers();
    a.tier = g.slot.tier;
    a.suppressed = g.stats.suppressed;
    a.scoped = g.scoped && g.stats.attachments.optic === 'scope';
  }

  private shoot(dt: number): void {
    const { input } = this.d;
    const m = this.match;
    this.busy = Math.max(0, this.busy - dt);
    const can =
      !this.paused &&
      this.busy <= 0 &&
      m.state.phase === 'live' &&
      !this.me.downed &&
      !m.over &&
      // Nobody shoots in a full sprint. The knife cuts at any speed, and a Runner is made for it
      (this.guns.knife || this.player.stance !== 'tac_sprint' || (isBow(this.guns.slot.id) && this.guns.slot.bow?.grip === 'runner'));
    const press = (a: Action) => ({ down: !this.paused && input.isDown(a), now: !this.paused && input.framePressed(a) });
    const cut = this.blade.update(dt, this.guns.knife, this.guns.raise, can, press('fire'), press('ads'));
    if (cut) this.swing(cut === 'heavy');
    this.stage.hands.outfit = outfitOf(this.d.progress);
    if (this.guns.knife && !this.hadKnife) this.stage.audio.knife();
    this.hadKnife = this.guns.knife;
    const once = this.onceFrame;
    once.clear();
    for (const a of ['fire', 'reload', 'swap', 'slot1', 'slot2', 'slot3'] as const) if (!this.paused && input.framePressed(a)) once.add(a);
    // A shot out of a full sprint first lowers the pace, then fires
    if (this.player.stance === 'tac_sprint' && input.isDown('fire') && !this.guns.knife) this.preShot += dt;
    else this.preShot = 0;
    const n = Math.max(1, Math.ceil(dt / STEP));
    for (let i = 0; i < n; i++) {
      const shot = this.guns.update(
        dt / n,
        { isDown: (a) => !this.paused && input.isDown(a) && !(this.me.downed && a === 'ads'), framePressed: (a) => i === 0 && once.has(a) },
        {
          stance: this.player.stance,
          grounded: this.player.grounded,
          speed: Math.hypot(this.player.velocity.x, this.player.velocity.z),
          fastHands: this.me.perks.has('hands'),
          rapidFire: this.me.perks.has('tempo') || this.me.over > 0,
          ...(this.desk ? { hands: handSpeed(this.me), rate: fireRate(this.me) } : {}),
          overdrive: this.me.over > 0,
          infiniteReserve: !!this.course || !!this.range || this.d.cfg.mode === 'gunladder',
          canFire: can || (this.preShot > 0.07 && this.busy <= 0 && m.state.phase === 'live'),
        }
      );
      if (shot) this.fire(shot);
    }
    // The string is heard once for every draw, not when legs do the work
    const drawn = isBow(this.guns.slot.id) && !this.guns.knife ? this.guns.draw : 0;
    if (drawn > 0.12 && this.wasDrawn <= 0.12 && input.isDown('fire')) this.stage.audio.bow('draw', null);
    this.wasDrawn = drawn;
    if (this.guns.ads > 0.5 !== this.prevAds) {
      this.prevAds = !this.prevAds;
      this.stage.audio.aim(this.prevAds);
    }
    if (this.tut) this.tut.slot = this.guns.active;
  }

  private fire(s: Shot): void {
    const { session, settings } = this.d;
    const p = this.player;
    // The shot leaves the eye of this picture and meets everybody where this picture shows them
    const { x, y, z } = this.v.lerpVectors(p.prevPosition, p.position, this.alpha);
    const eye: Vec3 = [x, y + lerp(p.prevEye, p.eye, this.alpha), z];
    const pitch = p.pitch + this.rig.pitch;
    const yaw = p.yaw + this.rig.yaw;
    const dir: Vec3 = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const dirs = Array.from({ length: s.pellets }, () => scatter(dir, s.spreadRad, Math.random));
    const big = ['shotgun', 'sniper', 'lmg'].includes(s.stats.base.weaponClass) || s.weaponId === 'undertow';
    this.sync();
    const fx = this.stage.fx;
    const hands = this.stage.hands;
    hands.fire(s.recoilV, s.recoilH, big);
    lifeShot();
    this.stage.camera.updateMatrixWorld(true);
    const mz = hands.muzzle(this.v);
    if (isWonder(s.weaponId)) {
      // No powder: a short glimmer in its own colour
      const c = WONDER_DEFS[s.weaponId].accent;
      fx.sprite('flash', mz.x, mz.y, mz.z, 0, 0, 0, 0.07, big ? 0.4 : 0.2, 0.08, c, 1.6);
      fx.flash(mz.x, mz.y + 0.5, mz.z, 3, 0.07, c);
    } else if (isBow(s.weaponId)) fx.sprite('spark', mz.x, mz.y, mz.z, dir[0], dir[1], dir[2], 0.12, 0.03, 0.01, 0xffd9df, 2);
    else fx.muzzle(mz, s.stats.suppressed, big, s.tier ? TIER_COLOR[tierShown(s.tier)] : s.stats.base.light);
    this.f.set(1, 0, 0).applyQuaternion(this.stage.camera.quaternion);
    if (!isMagic(s.weaponId) && !s.stats.base.light) fx.shell(hands.ejectPort(this.v2), this.f, s.stats.base.weaponClass === 'shotgun');
    this.stage.audio.shot(s.weaponId, s.stats.suppressed, tierShown(s.tier), null);
    if (!isMagic(s.weaponId)) {
      const shotgun = s.stats.base.weaponClass === 'shotgun';
      this.stage.audio.lastRounds(lastRounds(this.guns.slot.mag, this.guns.magCap(this.guns.slot)));
      if (!s.stats.base.light) this.stage.audio.casing(p.surface, shotgun);
      this.d.input.rumble(big || shotgun ? 0.55 : 0.12, big || shotgun ? 0.6 : 0.3, big || shotgun ? 110 : 45);
    }
    if (this.match.authority) this.match.fire(this.me, eye, dirs, s.stats, null, s.draw);
    else {
      // Show the shot at once; whether it hit is decided by the host
      const targets = [...this.match.actors.values()].filter((a) => a.alive && this.match.hostile(this.me, a));
      for (const d of isMagic(s.weaponId) ? [] : dirs) {
        const r = trace(this.stage.world, targets, this.me, eye, d, s.stats, s.tier, null);
        this.trail(mz, r.end.p, r.end.n, r.end.s, tierShown(s.tier));
      }
      session!.fire(eye, dirs, s.weaponId, s.draw);
    }
    if (this.course) this.hitTargets(eye, dirs);
    // Half of it stays and wants to be pulled down, the other half settles by itself
    p.look(s.recoilH * 0.5, s.recoilV * 0.5);
    this.rig.kick(s.recoilV * 0.5, s.recoilH * 0.5);
    this.rig.shake((big ? 0.16 : 0.035) * settings.shake);
  }
  private hitTargets(o: Vec3, dirs: Vec3[]): void {
    const c = this.course!;
    for (const d of dirs) {
      const h = this.stage.world.col.raycast(...o, ...d, 200);
      const i = c.shoot(o, d, h?.t ?? 200);
      if (i === null) continue;
      const p = c.targets[i].p;
      this.stage.fx.shatter(
        { minX: p[0] - 0.4, maxX: p[0] + 0.4, minY: p[1] - 0.4, maxY: p[1] + 0.4, minZ: p[2] - 0.06, maxZ: p[2] + 0.06 },
        'panel',
        o
      );
      this.stage.audio.ui('target');
      this.stage.audio.hit('kill');
      this.hud.hit('kill');
      if (this.tut) this.tut.hits++;
    }
  }
  private trail(from: THREE.Vector3, p: Vec3, n: Vec3, s: Surface | null, tier: number): void {
    const fx = this.stage.fx;
    if (this.v2.set(...p).distanceTo(from) > 3) fx.tracer(from, p, tier ? TIER_COLOR[tier] : 0xffc98a);
    if (s && s !== 'flesh') {
      fx.impact(p, n, s, this.stage.camera.position);
      this.stage.audio.impact(s, p);
    }
  }
  /** Where the gun of somebody ends in this picture. */
  private muzzleOf(id: string): THREE.Vector3 | null {
    if (id === this.me.id) return this.stage.hands.muzzle(new THREE.Vector3());
    const f = this.stage.cast.get(id);
    return f?.root.visible ? f.muzzle(new THREE.Vector3()) : null;
  }
  private free(): boolean {
    return this.me.mobile && this.busy <= 0 && this.match.state.phase === 'live' && !this.replay.playing;
  }
  private toss(kind: ThrowId): void {
    const c = this.stage.camera;
    c.getWorldDirection(this.v);
    const o = c.position;
    const pv = this.player.velocity;
    const p: Vec3 = [o.x + this.v.x * 0.4, o.y - 0.12, o.z + this.v.z * 0.4];
    const v: Vec3 = [this.v.x * 17 + pv.x * 0.6, this.v.y * 17 + 3.4 + Math.max(0, pv.y * 0.3), this.v.z * 17 + pv.z * 0.6];
    this.stage.hands.throwItem(kind);
    this.stage.audio.throwable('throw');
    this.busy = 0.32;
    if (this.match.authority) this.match.throwItem(this.me, kind, p, v);
    else this.d.session!.throwItem(kind, p, v);
  }
  private throwLethal(): void {
    if (!this.free() || this.me.grenades <= 0) return;
    this.toss(this.me.kit!.lethal);
    if (!this.match.authority) this.me.grenades--;
    if (this.tutorial) this.me.grenades = 2;
  }
  private useTactical(): void {
    const { me } = this;
    if (!this.free() || me.tacticals <= 0) return;
    const kind = me.kit!.tactical;
    if (kind !== 'stim') this.toss(kind);
    else {
      this.busy = 0.45;
      if (this.match.authority) {
        this.match.arsenal.stim(me);
        return;
      }
      this.d.session!.stim();
    }
    if (!this.match.authority) me.tacticals--;
  }
  private swing(heavy = false): void {
    if (!this.free()) return;
    // The knife keeps its own time, see Blade. Whoever puts it away has the hands free
    this.busy = this.guns.knife ? 0.08 : LIGHT_CUT;
    this.stage.hands.swing(heavy);
    lifeShot();
    this.sync();
    if (this.match.authority) this.match.arsenal.swing(this.me, heavy);
    else this.d.session!.swing(heavy, this.guns.knife);
  }
  private callStreak(i: number): void {
    const { me, match: m } = this;
    // Bought ones wait in the order they were bought
    const kind: StreakId | undefined = this.desk ? (Object.keys(me.calls) as StreakId[])[i] : me.kit?.streaks[i];
    if (!kind || !this.free() || !(this.desk || me.bank[i] > 0)) return;
    const c = this.stage.camera;
    c.getWorldDirection(this.v);
    const o = c.position;
    const h = this.stage.world.col.raycast(o.x, o.y, o.z, this.v.x, this.v.y, this.v.z, 90);
    const d = h?.t ?? 40;
    const p: Vec3 = [o.x + this.v.x * d, Math.max(0, o.y + this.v.y * d), o.z + this.v.z * d];
    if (m.authority) m.arsenal.call(me, kind, p, this.player.yaw);
    else this.d.session!.call(kind, p, this.player.yaw);
  }
  private ping(): void {
    const c = this.stage.camera;
    c.getWorldDirection(this.v);
    const o = c.position;
    const h = this.stage.world.col.raycast(o.x, o.y, o.z, this.v.x, this.v.y, this.v.z, 160);
    const max = h?.t ?? 60;
    let p: Vec3 = [o.x + this.v.x * max, o.y + this.v.y * max, o.z + this.v.z * max];
    let foe = false;
    for (const a of this.match.actors.values()) {
      if (!a.alive || !this.match.hostile(this.me, a)) continue;
      this.v2.set(a.x - o.x, a.y + 1 - o.y, a.z - o.z);
      const d = this.v2.dot(this.v);
      if (d > 0 && d < max && this.v2.addScaledVector(this.v, -d).length() < 0.9 + d * 0.02) {
        p = [a.x, a.y + 1.9, a.z];
        foe = true;
      }
    }
    if (this.d.session) this.d.session.mark(p, foe);
    else this.on({ t: 'ping', id: this.me.id, p, foe });
  }

  // ---- events -----------------------------------------------------------------

  private cls(a: Actor | undefined): string {
    return !a ? 'b' : a === this.me ? 'me' : a.team >= 0 && a.team === this.me.team ? 'a' : 'b';
  }
  private on(e: SimEvent): void {
    const { hud, stage, me, match: m } = this;
    const { fx, audio, cast } = stage;
    // The last one of a round falls a little slower than all the others
    if (e.t === 'banner' && e.name === 'clear' && this.stage.time - this.lastKill < 0.4) this.stop.add(0.22, true);
    if (this.desk?.on(e)) return;
    const actor = 'id' in e && typeof e.id === 'string' ? m.actors.get(e.id) : undefined;
    switch (e.t) {
      case 'spawn': {
        if (e.id === me.id) {
          this.player.spawn(e.p[0], e.p[1], e.p[2], e.yaw);
          this.ride.reset();
          if (!m.authority) m.suit(me);
          if (this.pendingGear || !this.spawned || this.d.cfg.mode === 'zombies') this.equip();
          else this.guns.refill();
          this.pendingGear = false;
          this.guns.select(0);
          this.spawned = true;
          this.busy = 0;
          this.stopReplay();
          this.rig.reset();
          this.killer = null;
          this.watch = '';
          hud.dead(null);
        } else fx.dust(e.p[0], e.p[1] + 0.1, e.p[2], 4, 0xdfe6ea);
        break;
      }
      case 'shot': {
        if (e.id === me.id) {
          if (m.authority) for (const x of e.ends) this.trail(stage.hands.muzzle(this.v), x.p, x.n, x.s, e.tier);
          break;
        }
        const f = cast.get(e.id);
        f?.fire();
        const from = f && f.root.visible ? f.muzzle(new THREE.Vector3()) : new THREE.Vector3(...e.o);
        fx.muzzle(from, e.quiet, false);
        audio.shot(e.w, e.quiet, e.tier, [from.x, from.y, from.z]);
        const c = stage.camera.position;
        for (const x of e.ends) {
          this.trail(from, x.p, x.n, x.s, e.tier);
          // Bullets passing close by
          this.v.set(x.p[0] - from.x, x.p[1] - from.y, x.p[2] - from.z);
          const L = this.v.length();
          const k = clamp(this.v2.copy(c).sub(from).dot(this.v) / (L * L || 1), 0, 1);
          this.v2.copy(from).addScaledVector(this.v, k);
          if (me.alive && this.cls(actor) === 'b' && k > 0.05 && k < 0.98 && this.v2.distanceTo(c) < 1.8)
            audio.whizz([this.v2.x, this.v2.y, this.v2.z]);
        }
        break;
      }
      case 'hurt': {
        const z = actor?.kind === 'zombie';
        cast.get(e.id)?.hit();
        if (e.id === me.id) {
          this.d.onHurt?.();
          this.hurtFx = Math.min(1, this.hurtFx + e.dmg / 45);
          audio.hurt(Math.min(1, e.dmg / 40));
          this.d.input.rumble(Math.min(1, e.dmg / 40), 0.3, 160);
          const a = Math.atan2(-(e.from[0] - me.x), -(e.from[2] - me.z));
          hud.hurt(a);
          this.rig.flinch(Math.sin(a - this.player.yaw) * -0.02);
          this.rig.shake(Math.min(0.3, e.dmg / 120));
        } else fx.hit(e.at, actor ? (z ? 0x9fae6a : cast.color(actor, me)) : 0xffffff, e.head, !!z);
        if (e.by === me.id && e.id !== me.id) {
          hud.hit(e.head ? 'head' : 'body');
          lifeHit();
          audio.hit(e.head ? 'head' : 'body');
          const d = this.dmg.find((x) => x.id === e.id && x.age < 0.55);
          if (d) {
            d.n += e.dmg;
            d.age = 0.12;
            d.head ||= e.head;
            d.p = e.at;
          } else this.dmg.push({ id: e.id, p: e.at, n: e.dmg, head: e.head, age: 0 });
        }
        break;
      }
      case 'kill':
        this.onKill(e, actor);
        break;
      case 'throw':
        if (e.by !== me.id) audio.throwable('throw', e.p);
        break;
      case 'stick':
        audio.throwable('stick', e.p);
        this.stuckTo = e.to;
        if (e.to === me.id) {
          hud.banner(t('stuck'), 'bad');
          this.rig.shake(0.2);
        }
        break;
      case 'flash': {
        fx.bang(e.p);
        audio.throwable('flash', e.p);
        const own = e.hit.find((h) => h.id === me.id);
        if (own) audio.deafen(own.k);
        if (e.by === me.id && e.hit.some((h) => h.id !== me.id)) {
          hud.hit('body');
          audio.hit('body');
        }
        break;
      }
      case 'cloud':
        audio.throwable(e.kind, e.p, e.life);
        break;
      case 'stim':
        if (e.id === me.id) {
          audio.stim();
          stage.hands.stim();
        }
        break;
      case 'swing':
        if (e.id !== me.id) {
          cast.get(e.id)?.fire();
          if (actor) audio.melee(!!e.hit, [actor.x, actor.y + 1.3, actor.z]);
        } else {
          audio.melee(!!e.hit);
          if (e.hit) {
            // A blade that meets something is stopped by it
            this.stop.add(0.04);
            this.rig.shake(0.07 * this.d.settings.shake);
            this.d.input.rumble(0.5, 0.4, 80);
          }
        }
        break;
      case 'wonder':
        if (e.k === 'catch' && e.by === me.id) this.guns.giveBack('pinball');
        stage.wonders.on(e, m, (id) => this.muzzleOf(id), 'by' in e && e.by === me.id);
        break;
      case 'bow':
        if (e.k === 'caught' && e.by === me.id) this.guns.giveBack('nocturne');
        if (e.k === 'gust' && e.by === me.id) this.lifted(e.p);
        stage.bow.on(e, (id) => this.muzzleOf(id), 'by' in e && e.by === me.id, stage.camera.position);
        break;
      case 'owl':
        if (e.k === 'string' && e.by === me.id) this.guns.string(me.bow);
        break;
      case 'unit':
        break;
      case 'unitfire': {
        const u = m.arsenal.units.find((x) => x.id === e.id);
        if (!u) break;
        const from = stage.supports.muzzle(e.id, e.from).clone();
        if (u.kind === 'mine') break;
        fx.muzzle(from, false, u.kind !== 'wingman');
        for (const x of e.ends) this.trail(from, x.p, x.n, u.kind === 'gunship' ? null : x.s, 0);
        audio.unitShot(u.kind, e.from);
        break;
      }
      case 'spark':
        this.spark(e);
        break;
      case 'ware':
        if (e.id === me.id && e.cost > 0) audio.ui('buy');
        break;
      case 'unithit':
        if (e.by === me.id) {
          hud.hit('body');
          audio.hit('body');
        }
        break;
      case 'unitend':
        if (e.boom) {
          fx.boom(e.p, 2.6, 'unit');
          audio.boom('grenade', e.p);
        }
        break;
      case 'earned':
        if (e.id === me.id) {
          hud.banner(t('streak_ready', { name: tx(`st_${e.kind}`) }), 'good');
          audio.ui('streak');
        }
        break;
      case 'spit':
        audio.zombie('spit', e.p);
        break;
      case 'boom': {
        fx.boom(e.p, e.r, e.kind);
        audio.boom(LOUD[e.kind], e.p);
        const d = stage.camera.position.distanceTo(this.v.set(...e.p));
        this.rig.shake(clamp((e.r * 2.6 - d) / (e.r * 2.6), 0, 1) * (e.kind === 'spit' ? 0.25 : 0.85));
        if (this.tut && e.kind !== 'spit') this.tut.boom = Math.hypot(e.p[0] - COURSE.circle.x, e.p[2]);
        break;
      }
      case 'break': {
        const kinds = new Set<string>();
        for (const id of e.ids) {
          const b = stage.world.breakables[id];
          stage.map.hidePiece(id);
          fx.shatter(b.box, b.kind, e.from);
          if (!kinds.has(b.kind))
            audio.breakSound(b.kind, [(b.box.minX + b.box.maxX) / 2, (b.box.minY + b.box.maxY) / 2, (b.box.minZ + b.box.maxZ) / 2]);
          kinds.add(b.kind);
        }
        break;
      }
      case 'gate': {
        const g = stage.world.gates.find((x) => x.def.id === e.id)?.def;
        if (g) {
          audio.gate([g.x, g.y + 1, g.z]);
          fx.dust(g.x, g.y + 0.3, g.z, 8);
        }
        break;
      }
      case 'planks': {
        const b = stage.world.barricades[e.id].def;
        audio.planks([b.x, b.y + 1, b.z], !!e.by);
        break;
      }
      case 'streak':
        {
          const ours = !!actor && (actor === me || !m.hostile(me, actor));
          audio.streak(e.kind, ours);
          const name = tx(`st_${e.kind}`);
          if (!ours) hud.banner(t('streak_foe', { name }), 'bad');
          else if (actor === me) hud.banner(name, 'good');
          if (e.kind === 'airstrike') {
            if (!stage.def?.indoor) stage.supports.jet(e.p, e.d);
            audio.jet(e.p);
          }
        }
        break;
      case 'power':
        if (e.by) {
          audio.ui('power');
          hud.banner(tx(`pu_${e.kind}`), 'good');
        }
        break;
      case 'grant':
        if (e.id === me.id) this.onGrant(e);
        break;
      case 'deny':
        if (e.id === me.id) {
          audio.ui('deny');
          hud.banner(e.why === 'place' ? t('streak_no') : tx(`deny_${e.why}`), 'bad');
        }
        break;
      case 'limb': {
        const f = cast.get(e.id);
        f?.limb(e.part);
        if (actor)
          for (let i = 0; i < 5; i++)
            fx.burst(
              this.v.set(actor.x, actor.y + (e.part === 'legs' ? 0.4 : e.part === 'arm' ? 1.2 : 1.65), actor.z),
              [0, 0.4, 0],
              0x7a2f28,
              i
            );
        break;
      }
      case 'melee':
        if (actor) audio.zombie('attack', [actor.x, actor.y + 1.3, actor.z], actor.size);
        break;
      case 'ping':
        if (this.cls(actor) === 'b' && TEAM_MODES.has(this.d.cfg.mode)) break;
        this.pings = this.pings.filter((x) => x.id !== e.id);
        this.pings.push({ id: e.id, p: e.p, foe: e.foe, t: 6, name: actor?.name ?? '' });
        audio.ui('chat');
        break;
      case 'chat':
        if (this.d.session?.muted.has(e.id)) break;
        hud.say(actor?.name ?? '', tx(`chat_${e.n}`));
        audio.ui('chat');
        break;
      case 'banner':
        this.banner(e);
        break;
      case 'end':
        this.winner = { w: e.winner, won: e.won };
        if (this.overT < 0) this.overT = 1.6;
        break;
    }
  }
  /** The wind of an own arrow takes its owner along. */
  private lifted(q: Vec3): void {
    const p = this.player;
    const d = Math.hypot(p.position.x - q[0], p.position.y + 0.9 - q[1], p.position.z - q[2]);
    if (d > GUST.own || !this.me.mobile || this.ride.on) return;
    p.velocity.y = Math.max(p.velocity.y, GUST.lift);
    this.stage.audio.wonder('throw', null);
    this.rig.shake(0.06);
  }
  /** Special rounds and electricity: short, bright, and gone. */
  private spark(e: Extract<SimEvent, { t: 'spark' }>): void {
    const { fx, audio, camera } = this.stage;
    const [x, y, z] = e.from;
    const c = SPARK[e.kind];
    if (e.kind === 'blast') {
      fx.boom(e.from, 2, 'shell');
      audio.boom('grenade', e.from);
      return;
    }
    // Far away nobody sees more than the lines
    const n = camera.position.distanceTo(this.v.set(x, y, z)) < 30 ? 9 : 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      const up = e.kind === 'fire' ? 2.6 : e.kind === 'frost' ? 0.6 : 1.6;
      fx.sprite(
        e.kind === 'fire' ? 'glow' : 'spark',
        x,
        y,
        z,
        Math.cos(a) * 1.9,
        up,
        Math.sin(a) * 1.9,
        0.45,
        e.kind === 'fire' ? 0.5 : 0.035,
        0.01,
        c,
        4,
        4
      );
    }
    for (const p of e.to) {
      this.v2.set(x, y, z);
      fx.tracer(this.v2, p, c);
      fx.sprite('glow', p[0], p[1], p[2], 0, 0, 0, 0.18, 0.9, 0.3, c, 4);
    }
  }
  private winner: { w: string | number | null; won?: boolean } = { w: null };
  private finished: { time: number; best: boolean } | null = null;

  private onKill(e: Extract<SimEvent, { t: 'kill' }>, v: Actor | undefined): void {
    const { me, hud, stage, match: m } = this;
    if (!v) return;
    const by = m.actors.get(e.by);
    const z = v.kind === 'zombie';
    stage.cast.die(e.id, e.dir, e.head);
    const at: Vec3 = [v.x, v.y + 1, v.z];
    if (z) stage.audio.zombie('die', at, v.size);
    const how =
      e.w in WEAPON_DEFS
        ? WEAPON_DEFS[e.w as WeaponId].name.split(' ')[1]
        : e.w === 'frag' || e.w === 'sticky'
          ? tx(`t_${e.w}`)
          : tx(`weapon_${e.w}`);
    if (!z)
      hud.feed(
        by ? { name: by.name, cls: this.cls(by) } : null,
        { w: e.w, label: how, head: e.head, wall: !!e.wall },
        {
          name: v.name,
          cls: this.cls(v),
        }
      );
    if (e.assists.includes(me.id)) hud.kill(t('assist'), '+50', []);
    if (by === me && v !== me) {
      // Ammunition has to stay worth something against a horde
      if (this.desk) this.guns.giveBack('nocturne');
      if (!isMagic(this.guns.slot.id)) this.guns.scavenge(z ? (m.state.rules?.includes('scarce') ? 0.1 : loot(me)) : 1);
      this.multi = this.multiT > 0 ? this.multi + 1 : 1;
      this.multiT = z ? CHAIN : 4;
      const kind = e.head ? 'crown' : 'kill';
      hud.hit(kind);
      stage.audio.hit(kind, this.multi);
      this.stop.add(e.head ? 0.065 : 0.045, v.zombie === 'boss');
      this.d.input.rumble(e.head ? 0.7 : 0.45, 0.5, e.head ? 130 : 90);
      this.lastKill = this.stage.time;
      this.heat = 1;
      const w = e.w as WeaponId;
      if (w in WEAPON_DEFS && !isMagic(w)) this.stats.weapons[w] = (this.stats.weapons[w] ?? 0) + 1;
      if (e.head) this.stats.heads++;
      const medals: string[] = [];
      if (e.head) medals.push(t('headshot'));
      if (this.player.stance === 'slide') {
        this.stats.slide++;
        medals.push(t('slide_kill'));
      } else if (!this.player.grounded) {
        this.stats.air++;
        medals.push(t('air_kill'));
      }
      if (e.w === 'sticky' && this.stuckTo === v.id) medals.push(t('stuck'));
      if (e.wall) medals.push(t('wallbang'));
      if (Math.hypot(v.x - me.x, v.z - me.z) > 45) medals.push(t('longshot'));
      if (v.id === this.nemesis) {
        medals.push(t('revenge'));
        this.nemesis = '';
      }
      if (!z && this.multi > 1)
        medals.push(this.multi === 2 ? t('double') : this.multi === 3 ? t('triple') : t('multi', { n: this.multi }));
      this.stats.best = Math.max(this.stats.best, me.streak);
      if (z) hud.kill(this.multi > 1 ? t('chain', { n: this.multi }) : '', `+${e.pts}`, medals.slice(0, 1), true);
      else hud.kill(v.name, `+${e.pts}`, medals.slice(0, 2));
      this.dmg = this.dmg.filter((d) => d.id !== e.id);
    }
    if (v.zombie === 'boss') {
      stage.audio.giant();
      this.stop.add(0.32, true);
      this.rig.shake(clamp(1 - Math.hypot(v.x - me.x, v.z - me.z) / 40, 0.1, 1) * 0.5 * this.d.settings.shake);
      this.d.input.rumble(1, 0.7, 420);
    }
    if (v === me) {
      this.deadT = 0;
      this.killer = { id: by?.id ?? '', name: by?.name ?? '', w: how };
      this.nemesis = by?.id ?? '';
      this.camReplay = !!by && !z && by.kind !== 'zombie' && this.d.settings.killcam && !m.over;
      this.watch = '';
      stage.audio.hurt(1);
      if (this.course) this.course.restart();
    }
  }
  private onGrant(e: Extract<SimEvent, { t: 'grant' }>): void {
    const g = this.guns;
    const { audio } = this.stage;
    if (e.cost > 0 && !this.desk) audio.ui('buy');
    if (e.what === 'weapon' && e.weapon) {
      if (this.desk) g.take(e.weapon, e.skin);
      else g.replaceActive(e.weapon, {}, e.skin);
      if (e.tier) g.overclock(e.tier);
      if (isBow(e.weapon)) g.string(this.me.bow);
      if (isMagic(e.weapon) && this.desk) this.hud.banner(gunName(e.weapon), 'good', tx(`wonder_${e.weapon}`));
      return;
    }
    if (e.what === 'refill' || e.what === 'ammo') g.refill();
    else if (e.what === 'overclock') {
      g.overclock(e.tier);
      this.stage.hands.forged();
    } else if (e.what.startsWith('perk_')) {
      this.stage.hands.stim();
      this.busy = 0.45;
    }
    this.sync();
  }
  private banner(e: Extract<SimEvent, { t: 'banner' }>): void {
    const { hud, me } = this;
    const a = this.stage.audio;
    if (e.to && e.to !== me.id) return;
    const mode = this.d.cfg.mode;
    let key: string = e.key;
    let tone: 'good' | 'bad' | '' = '';
    if (e.key === 'zone_taken' || e.key === 'round_won') {
      const ours = e.team === me.team;
      tone = ours ? 'good' : 'bad';
      if (!ours) key = e.key === 'zone_taken' ? 'zone_lost' : 'round_lost';
      a.ui(ours ? 'zone' : 'zoneLost');
    } else if (e.key === 'go') {
      if (mode === 'tutorial' || mode === 'range') return;
      a.ui('go');
    } else if (e.key === 'round') a.ui('round');
    else if (e.key === 'lead' || e.key === 'promoted' || e.key === 'quest_done' || e.key === 'revived') {
      tone = 'good';
      a.ui('level');
    } else if (e.key === 'downed' && e.name === this.me.name) {
      // The prompt in the middle already says it
      a.ui('zoneLost');
      return;
    } else if (e.key === 'lost_lead' || e.key === 'demoted' || e.key === 'downed') {
      tone = 'bad';
      a.ui('zoneLost');
    } else if (e.key === 'boss') {
      tone = 'bad';
      a.zombie('roar', [me.x + 6, me.y + 2, me.z], 1.8);
    } else if (e.key === 'train') {
      const t0 = this.stage.world.movers.find((x) => x.def.deadly);
      if (t0) a.train([t0.x, t0.y + 1, me.z]);
      if (Math.abs(me.y - (t0?.y ?? 0)) > 3) return;
    }
    const name = e.key === 'mutator' ? tx(`mu_${e.name}`) : (e.name ?? '');
    hud.banner(tx(`b_${key}`, { n: e.n ?? '', name, z: 'ABC'[e.n ?? 0] ?? '' }), tone);
    if (e.key === 'promoted') a.ui('level');
  }
  private onCourse(e: Parameters<Parameters<Course['update']>[4]>[0]): void {
    const { hud, stage } = this;
    if (e.t === 'start') stage.audio.ui('go');
    if (e.t === 'ring') {
      stage.audio.ui('ring');
      if (e.split !== null) hud.split(e.split);
    }
    if (e.t === 'finish') {
      this.finished = { time: e.time, best: e.best };
      this.winner = { w: null, won: true };
      hud.banner(t('run_done'), 'good', e.best ? t('new_best') : undefined);
      stage.audio.ui('win');
      this.overT = 1.3;
    }
  }

  // ---- picture ------------------------------------------------------------------

  private nextWatch(): void {
    const list = [...this.match.actors.values()].filter(
      (a) => a.alive && a !== this.me && a.kind !== 'zombie' && (a.team === this.me.team || !TEAM_MODES.has(this.d.cfg.mode))
    );
    if (!list.length) return;
    const i = list.findIndex((a) => a.id === this.watch);
    this.watch = list[(i + 1) % list.length].id;
  }
  private stopReplay(): void {
    this.replay.stop();
    this.camReplay = false;
  }

  private view(dt: number, vis: number): void {
    const { stage, me, match: m } = this;
    const s = this.d.settings;
    const cam = stage.camera;
    const calm = s.reducedMotion ? 0.25 : 1;
    let hide: string | null = me.id;
    let actors = m.actors;
    let hands = false;
    const fx = stage.renderer.fx;

    if (me.alive && this.spawned) {
      this.rig.update(dt, this.alpha, this.player, {
        fov: s.fov,
        speedFov: s.speedFov && !s.reducedMotion,
        ads: this.guns.ads,
        // Magnifying sights enlarge inside the glass only
        zoom: this.guns.magnified ? 1.2 : s.adsZoom ? this.guns.stats.zoom : 1 + (this.guns.stats.zoom - 1) * 0.35,
        tilt: s.cameraTilt * calm,
        shake: s.shake * calm,
      });
      hands = !me.downed;
    } else {
      this.deadT += dt;
      if (this.camReplay && this.deadT > 0.75 && !this.replay.playing) {
        this.camReplay = false;
        if (this.replay.play(2.6)) stage.audio.ui('tick');
      }
      if (this.replay.playing) {
        const old = this.replay.step(vis, m.actors);
        const k = old.get(this.killer?.id ?? '');
        if (k) {
          actors = old;
          hide = k.id;
          cam.position.set(k.x, k.eyeY, k.z);
          cam.rotation.set(k.pitch, k.yaw, 0);
          this.rig.set(damp(this.rig.fov, k.ads ? vertical(62) : vertical(90), 12, dt));
        }
      } else this.deadCam(dt);
      if (this.replay.playing === false && !me.alive) hide = null;
    }
    this.replay.record(m.clock, m.actors.values());

    // Ghost of the best run
    if (this.ghost && this.course) {
      const g = this.ghost;
      const i = this.course.time * 10;
      const n = Math.floor(i);
      const p = g.path;
      const on = this.course.running && n * 3 + 5 < p.length;
      g.a.alive = on;
      if (on) {
        const k = i - n;
        const q = (o: number) => p[n * 3 + o] + (p[n * 3 + 3 + o] - p[n * 3 + o]) * k;
        const vx = (p[n * 3 + 3] - p[n * 3]) * 10;
        const vz = (p[n * 3 + 5] - p[n * 3 + 2]) * 10;
        g.a.x = q(0);
        g.a.y = q(1);
        g.a.z = q(2);
        g.a.vx = vx;
        g.a.vz = vz;
        if (Math.hypot(vx, vz) > 0.5) g.a.yaw = Math.atan2(-vx, -vz);
        g.a.stance = Math.hypot(vx, vz) > 7 ? 'sprint' : 'stand';
        g.a.grounded = Math.abs(p[n * 3 + 4] - p[n * 3 + 1]) < 0.12;
      }
      actors = new Map(actors);
      if (on && Math.hypot(g.a.x - cam.position.x, g.a.z - cam.position.z) > 1.4) actors.set('ghost', g.a);
    }
    if (!this.replay.playing) actors = stage.wonders.among(vis, actors, m);
    stage.cast.update(vis, actors, me, hide, cam, m.still && !this.replay.playing);
    stage.wonders.update(vis, m, cam, me);
    stage.bow.update(vis, m);
    stage.owls.update(vis, m, this.desk ? me : null);
    stage.hands.root.visible = hands && !this.covered;
    if (hands) {
      const p = this.player;
      lifeTick(vis, this.guns.ads, s.reducedMotion);
      stage.hands.update(vis, this.guns, {
        stance: p.stance,
        speed: Math.hypot(p.velocity.x, p.velocity.z),
        grounded: p.grounded,
        lookX: this.lastLook.x,
        lookY: this.lastLook.y,
        vy: p.velocity.y,
        calm,
        hidden: this.covered,
      });
    }
    stage.props.update(vis, m, cam, stage.cast.palette, me.team, this.beacon(), this.course);

    stage.supports.update(vis, m, stage.fx, (id) => {
      const o = m.actors.get(id);
      return o ? stage.cast.color(o, me) : 0xffffff;
    });
    stage.audio.units(
      m.arsenal.units.flatMap((u) => (u.kind === 'mine' ? [] : { id: u.id, kind: u.kind, p: m.arsenal.unitAt(u, [0, 0, 0]) }))
    );
    this.hurtFx = Math.max(0, this.hurtFx - dt * 1.7);
    const low = me.alive ? clamp(1 - me.hp / (me.maxHp * 0.45), 0, 1) : 0;
    fx.hurt = Math.max(this.hurtFx * 0.8, low * 0.55);
    fx.grey = damp(fx.grey, !me.alive && !this.replay.playing ? 0.85 : low * 0.5, 5, dt);
    const { optic } = this.guns.stats.attachments;
    lens.up =
      hands && (this.guns.magnified || optic === 'lvt') && !this.guns.knife && !this.covered ? clamp(this.guns.ads * 1.6 - 0.6, 0, 1) : 0;
    lens.kind = optic as LensKind;
    lens.tan = Math.tan((vertical(s.fov) * Math.PI) / 360);
    lens.zoom = this.guns.stats.zoom;
    this.blur = damp(this.blur, s.reducedMotion || !me.alive ? 0 : clamp((this.player.currentSpeedKmh - 38) / 34, 0, 1), 5, dt);
    fx.speed = this.blur;
    this.desk?.view(vis);
    stage.draw(vis);
  }
  private deadCam(dt: number): void {
    const cam = this.stage.camera;
    const m = this.match;
    if (!this.watch && this.deadT > (this.killer ? 3.4 : 1) && this.me.timer <= 0 && m.mode.respawn(m, this.me) === null) this.nextWatch();
    const w = m.actors.get(this.watch);
    if (w?.alive) {
      const back = 3.1;
      const d: Vec3 = [Math.sin(w.yaw), 0.16, Math.cos(w.yaw)];
      const o: Vec3 = [w.x, w.y + 1.75, w.z];
      const h = this.stage.world.col.raycast(...o, ...d, back + 0.2);
      const l = Math.max(0.4, Math.min(back, (h?.t ?? 9) - 0.25));
      this.v.set(o[0] + d[0] * l + Math.cos(w.yaw) * 0.45, o[1] + d[1] * l, o[2] + d[2] * l - Math.sin(w.yaw) * 0.45);
      cam.position.lerp(this.v, 1 - Math.exp(-12 * dt));
      cam.rotation.set(
        damp(cam.rotation.x, w.pitch - 0.08, 10, dt),
        cam.rotation.y + wrapAngle(w.yaw - cam.rotation.y) * (1 - Math.exp(-10 * dt)),
        0
      );
      this.rig.set(damp(this.rig.fov, vertical(90), 6, dt));
      return;
    }
    this.watch = '';
    // Rise out of the body and look at whoever did it
    const k = m.actors.get(this.killer?.id ?? '');
    this.v.set(this.me.x, this.me.y + Math.min(3.4, 1.6 + this.deadT * 1.5), this.me.z);
    if (!this.spawned) {
      const p = this.stage.world.def.previewCamera;
      this.v.set(p.radius, p.height, 0);
      cam.position.copy(this.v);
      cam.rotation.set(-0.5, Math.PI / 2, 0);
      return;
    }
    const roof = this.stage.world.col.raycast(this.me.x, this.me.y + 1, this.me.z, 0, 1, 0, 3);
    if (roof) this.v.y = Math.min(this.v.y, this.me.y + 1 + roof.t - 0.3);
    cam.position.lerp(this.v, 1 - Math.exp(-6 * dt));
    if (k) {
      const y = Math.atan2(-(k.x - cam.position.x), -(k.z - cam.position.z));
      const x = Math.atan2(k.y + 1.2 - cam.position.y, Math.hypot(k.x - cam.position.x, k.z - cam.position.z));
      cam.rotation.set(
        damp(cam.rotation.x, x, 5, dt),
        cam.rotation.y + wrapAngle(y - cam.rotation.y) * (1 - Math.exp(-5 * dt)),
        damp(cam.rotation.z, 0, 6, dt)
      );
    }
  }
  private beacon(): { p: [number, number, number]; r: number } | null {
    if (this.tutorial) {
      const x = this.tutorial.beacon;
      if (x !== null) return { p: [x, 0.02, 0], r: 1.1 };
      if (this.tutorial.showCircle) return { p: [COURSE.circle.x, 0.02, 0], r: 3 };
    }
    return null;
  }

  // ---- sound ----------------------------------------------------------------------

  private sounds(dt: number): void {
    const { stage, me, match: m } = this;
    const a = stage.audio;
    const p = this.player;
    const kmh = me.alive && !this.paused ? p.currentSpeedKmh : 0;
    a.motion(kmh, me.alive && p.stance === 'slide' && p.grounded, p.surface);
    if (me.alive && (p.grounded || p.wallRunning) && p.stance !== 'slide' && kmh > (p.stance === 'crouch' ? 13 : 5)) {
      this.stepD += (kmh / 3.6) * dt;
      if (this.stepD > (kmh > 26 ? 2.5 : 2)) {
        this.stepD = 0;
        a.step(p.surface, null, kmh > 26 ? 1 : 0.65);
      }
    }
    const c = stage.camera.position;
    for (const o of m.actors.values()) {
      if (o === me || !o.alive || !o.grounded) continue;
      const v = Math.hypot(o.vx, o.vz);
      if (v < 1.5) continue;
      const d = (this.others.get(o.id) ?? 0) + v * dt;
      if (d > 2.3) {
        this.others.set(o.id, 0);
        const feet = o.kind === 'zombie' ? 'horde' : m.hostile(me, o) ? 'foe' : 'ally';
        if (Math.hypot(o.x - c.x, o.y - c.y, o.z - c.z) < FEET[feet].reach) {
          const floor = stage.world.col.raycast(o.x, o.y + 0.3, o.z, 0, -1, 0, 1)?.surface ?? 'concrete';
          a.step(floor, [o.x, o.y + 0.1, o.z], o.kind === 'zombie' ? o.size : v > 6 ? 1 : 0.7, feet);
        }
      } else this.others.set(o.id, d);
    }
    this.groanT -= dt;
    if (this.groanT < 0) {
      this.groanT = 0.7 + Math.random() * 1.5;
      const z = [...m.actors.values()].filter((o) => o.kind === 'zombie' && o.alive && Math.hypot(o.x - c.x, o.z - c.z) < 24);
      const o = z[Math.floor(Math.random() * z.length)];
      if (o) a.zombie(o.zombie === 'boss' ? 'roar' : 'groan', [o.x, o.y + 1.4, o.z], o.size);
    }
    if (me.alive && me.hp < me.maxHp * 0.35) a.heart(me.hp / me.maxHp);
    this.heat = Math.max(0, this.heat - dt * 0.12);
    if (me.sinceShot < 1 || me.sinceHurt < 1.5) this.heat = Math.min(1, this.heat + dt * 0.7);
    a.music?.set(this.d.cfg.mode === 'zombies' ? 'night' : 'match');
    if (this.desk) a.music?.intensity(this.done ? 0 : Math.max(this.desk.mood, this.heat * 0.5));
    else a.music?.intensity(this.done ? 0 : m.state.timeLeft > 0 && m.state.timeLeft < 60 ? Math.max(0.75, this.heat) : this.heat);
  }

  // ---- display ----------------------------------------------------------------------

  private show(dt: number): void {
    const { hud, me, match: m, guns: g } = this;
    const { settings: s, input } = this.d;
    const st = m.state;
    this.multiT -= dt;
    const slot = g.slot;
    const st2 = g.stats;
    const crossOn = me.alive && !this.replay.playing && (g.ads < 0.45 || g.knife || isBow(slot.id));
    const px = (deg: number) => (Math.tan((deg * Math.PI) / 180) / Math.tan((this.rig.fov * Math.PI) / 360)) * innerHeight * 0.5;
    const kit = me.kit ?? kitOf(classOf(this.d.loadout));
    this.aimed = crossOn || (this.desk && me.alive) ? this.aimedAt() : null;
    hud.frame(
      {
        hp: me.alive ? me.hp : 0,
        maxHp: me.maxHp,
        lethal: { id: kit.lethal, n: me.grenades },
        tactical: { id: kit.tactical, n: me.tacticals },
        streaks: (this.desk ? (Object.keys(me.calls) as StreakId[]).slice(0, 3) : m.arsenal.streaksOn ? kit.streaks : []).map((id, i) => ({
          id,
          k: this.desk ? 1 : clamp(me.run / STREAK_COST[id], 0, 1),
          n: this.desk ? (me.calls[id] ?? 0) : (me.bank[i] ?? 0),
          key: keyFor(s.bindings, `streak${i + 1}` as Action, false),
        })),
        run: me.run,
        weapon: slot.id,
        other: g.slots[1 - g.active]?.id ?? null,
        blind: me.alive ? clamp(me.blind / 1.4, 0, 1) : 0,
        jammed: m.arsenal.jammed(me),
        pulse: this.pulseReady,
        evade: 1 - this.player.evadeCooldown / this.player.evadeMaxCooldown,
        reload: g.reloading ? g.reloadProgress : undefined,
        mag: slot.mag,
        cap: g.magCap(slot),
        reserve: this.course || this.range || this.d.cfg.mode === 'gunladder' || isBow(slot.id) ? Infinity : slot.reserve,
        gun: g.knife ? KNIVES[this.stage.hands.pick.kind] : st2.base.name.split(' ')[1],
        knife: g.knife,
        tier: slot.tier,
        kmh: me.alive ? this.player.currentSpeedKmh : 0,
        aim: {
          on: me.alive && !this.replay.playing && (g.ads < 0.95 || g.knife || isBow(slot.id)),
          style: s.crosshair,
          shape: g.knife ? 'knife' : isBow(slot.id) ? 'bow' : st2.base.weaponClass,
          spread: g.knife
            ? 0
            : (isBow(slot.id) ? (1 - g.draw) * 13 : 0) + px(st2.hipDeg * (1 - (isBow(slot.id) ? g.ads : 0)) + g.bloom) * 0.62,
          speed: this.player.currentSpeedKmh / 3.6,
          sprint: g.knife ? 0 : this.player.stance === 'tac_sprint' ? 2 : this.player.stance === 'sprint' ? 1 : 0,
          air: !this.player.grounded,
          crouch: this.player.stance === 'crouch',
          ads: g.knife ? 0 : g.ads,
          reload: g.reloading && !g.knife ? g.reloadProgress : null,
          sinceShot: me.sinceShot,
          mag: slot.mag / Math.max(1, g.magCap(slot)),
          foe:
            !!this.aimed && (!g.knife || Math.hypot(this.aimed.x - me.x, this.aimed.z - me.z) < MELEE_RANGE + (this.aimed.size - 1) * 0.4),
        },
        strafe: this.player.strafeGain,
        points: this.d.cfg.mode === 'zombies' ? me.points : null,
        fps: s.showFps ? this.stage.renderer.stats.fps : null,
      },
      this.stage.camera.rotation.y,
      dt
    );

    // Countdown and death
    const cd = st.phase === 'countdown' && this.d.cfg.mode !== 'tutorial' && !this.range ? Math.ceil(st.countdown) : 0;
    if (cd !== this.lastCd) {
      this.lastCd = cd;
      hud.countdown(cd > 0 && cd < 4 ? String(cd) : '');
      if (cd > 0 && cd < 4) this.stage.audio.ui('tick');
    }
    const pad = input.device === 'pad';
    if (!me.alive && this.spawned && !this.done && this.overT < 0) {
      const w = m.actors.get(this.watch);
      const title = w
        ? t('spectate', { name: w.name })
        : this.killer?.name
          ? t('killed_by', { name: this.killer.name })
          : (this.killer?.w ?? '');
      const wait = m.authority ? me.timer : Math.max(0, 3 - this.deadT);
      const none = m.mode.respawn(m, me) === null;
      hud.dead({
        title,
        line: this.replay.playing
          ? `${keyFor(s.bindings, 'skip', pad)} ${t('skip_cam')}`
          : none
            ? t('wait_round')
            : t('back_in', { n: Math.max(1, Math.ceil(wait)) }),
      });
    } else hud.dead(me.downed && this.desk ? this.desk.down() : null);

    this.score();
    this.objective(pad);
    this.markers(dt);
    this.radar();
    if (input.isDown('scores')) {
      this.boardT -= dt;
      if (this.boardT <= 0) {
        this.boardT = 0.4;
        hud.board({ title: `${tx(`m_${this.d.cfg.mode}`)}, ${tx(`map_${this.d.cfg.mapId}`)}`, ...this.table() });
      }
    }
    if (st.phase === 'live') this.stats.live += dt;
    if (this.tutorial && this.tut) this.lesson(pad);
  }
  private lastCd = -1;

  private aimed: Actor | null = null;
  private aimedAt(): Actor | null {
    const c = this.stage.camera;
    c.getWorldDirection(this.v);
    const o = c.position;
    for (const a of this.match.actors.values()) {
      if (!a.alive || !this.match.hostile(this.me, a)) continue;
      this.v2.set(a.x - o.x, a.y + a.height * 0.55 - o.y, a.z - o.z);
      const d = this.v2.dot(this.v);
      if (d < 0 || d > 70) continue;
      const y = Math.abs(this.v2.y - this.v.y * d);
      const h = Math.hypot(this.v2.x - this.v.x * d, this.v2.z - this.v.z * d);
      if (h < 0.4 && y < a.height * 0.5 && this.stage.world.col.canSee(o.x, o.y, o.z, a.x, a.y + a.height * 0.6, a.z)) return a;
    }
    return null;
  }

  private score(): void {
    const { hud, me, match: m } = this;
    const st = m.state;
    const mode = this.d.cfg.mode;
    const pal = this.stage.cast.palette;
    let line: ScoreLine | null = null;
    if (this.desk) {
      const { device } = this.d.input;
      const key = (a: Action) => (device === 'touch' ? '' : keyFor(this.d.settings.bindings, a, device === 'pad'));
      this.desk.show({ market: key('loadout'), next: key('skip'), use: key('use') }, this.aimed);
      const c = this.stage.camera;
      if (this.replay.playing || this.done) hud.behind(null);
      else this.desk.guard(c.rotation.y, Math.atan(Math.tan((this.rig.fov * Math.PI) / 360) * c.aspect));
      return;
    }
    if (TEAM_MODES.has(mode)) {
      const us = me.team === 1 ? 1 : 0;
      const [a, b] = [st.teams[us], st.teams[1 - us]];
      line = { a, b, ka: a / st.limit, kb: b / st.limit };
      if (mode === 'elimination') {
        const n = [0, 0];
        for (const x of m.actors.values()) if (x.alive && x.team >= 0 && x.team < 2) n[x.team]++;
        line.sub = `${n[us]} : ${n[1 - us]}`;
      }
      if (st.zones)
        line.zones = st.zones.map((z, i) => {
          const to = z.k < 0 ? 0 : 1;
          const c = (team: number) => (team === me.team ? hex(pal.ally) : hex(pal.foe));
          return { label: 'ABC'[i], v: Math.abs(z.k), color: c(to), fill: z.owner < 0 ? 'rgb(20 32 43/.85)' : c(z.owner) };
        });
    } else if (mode === 'ffa' || mode === 'duel' || mode === 'gunladder') {
      let top = 0;
      for (const a of m.actors.values()) if (a !== me) top = Math.max(top, a.score);
      line = { a: me.score, b: top, ka: me.score / st.limit, kb: top / st.limit };
    }
    hud.scoreLine(line, st);
  }

  private objective(pad: boolean): void {
    const { hud, me, match: m } = this;
    const s = this.d.settings;
    const st = m.state;
    const c = this.course;
    if (this.d.cfg.mode === 'parcours' && c) {
      hud.runInfo(
        c.time,
        c.running || c.done
          ? `${t('run_rings')} ${c.next}/${c.rings.length}   ${t('run_targets')} ${c.targets.length - c.left}/${c.targets.length}`
          : t('run_start')
      );
      hud.objective(c.running ? `${keyFor(s.bindings, 'skip', pad)} ${t('restart_run')}` : t('run_penalty', { n: MISS_PENALTY }), 0);
      return;
    }
    if (this.range) {
      hud.range(this.range.sheet);
      const key = (a: Action) => keyFor(s.bindings, a, pad);
      hud.objective(t('rg_keys', { gun: key('loadout'), reset: key('skip') }), 0);
      return;
    }
    const q = st.quest;
    hud.objective(
      q && q.key !== 'done' ? tx(q.key === 'fuse' && this.match.state.shift ? 'q_fuse_one' : `q_${q.key}`, { n: q.step + 1 }) : null,
      q?.k ?? 0
    );

    let p: Prompt | null =
      this.desk && !this.replay.playing
        ? this.desk.prompt(keyFor(s.bindings, 'use', pad), m.useHeld.get(me.id) ?? (this.useDown ? 0.1 : 0))
        : null;
    this.usable = !!p;
    if (
      !p &&
      me.alive &&
      !this.guns.reloading &&
      this.guns.slot.mag <= this.guns.magCap(this.guns.slot) * 0.2 &&
      this.guns.slot.reserve > 0 &&
      this.match.state.phase === 'live'
    )
      p = { key: keyFor(s.bindings, 'reload', pad), label: t('reload_hint'), k: 0 };
    hud.prompt(p);
  }
  private lesson(pad: boolean): void {
    const T = this.tutorial!;
    const s = this.tut!;
    const p = this.player;
    s.x = p.position.x;
    s.y = p.position.y;
    s.z = p.position.z;
    s.stance = p.stance;
    s.slideHops = p.slideCancelCount;
    s.kicks = p.lastWallKickCount;
    s.chain = p.bhopChainCount;
    s.kmh = p.currentSpeedKmh;
    if (T.update(s)) {
      this.stage.audio.ui(T.finished ? 'win' : 'ring');
      if (T.finished) {
        this.winner = { w: null, won: true };
        this.overT = 2.4;
      }
    }
    this.hud.tip({ text: tx(T.tip), keys: T.keys.map((k) => keyFor(this.d.settings.bindings, k, pad)) });
    if (!T.finished) this.hud.objective(`${keyFor(this.d.settings.bindings, 'skip', pad)} ${t('tut_skip')}`, 0);
  }

  private project(x: number, y: number, z: number, edge: boolean): { x: number; y: number; on: boolean } | null {
    const c = this.stage.camera;
    this.v.set(x, y, z).applyMatrix4(c.matrixWorldInverse);
    const behind = this.v.z > -0.1;
    // Exactly beside the eye there is no point on the screen to divide by
    if (Math.abs(this.v.z) < 0.01) this.v.z = 0.01;
    this.v.applyMatrix4(c.projectionMatrix);
    let nx = this.v.x;
    let ny = this.v.y;
    const on = !behind && Math.abs(nx) < 1 && Math.abs(ny) < 1;
    if (!on) {
      if (!edge) return null;
      if (behind) {
        nx = -nx;
        ny = -Math.abs(ny) - 0.3;
      }
      const k = Math.max(Math.abs(nx) / 0.92, Math.abs(ny) / 0.82, 1e-3);
      nx /= k;
      ny /= k;
    }
    return { x: (nx * 0.5 + 0.5) * innerWidth, y: (-ny * 0.5 + 0.5) * innerHeight, on };
  }
  private markers(dt: number): void {
    const out: Mark[] = [];
    const { me, match: m } = this;
    const cam = this.stage.camera.position;
    const pal = this.stage.cast.palette;
    if (!this.replay.playing && !this.done) {
      const team = TEAM_MODES.has(this.d.cfg.mode) || this.d.cfg.mode === 'zombies';
      for (const a of m.actors.values()) {
        if (a === me || !a.alive || a.kind === 'zombie') continue;
        const mate = team && a.team === me.team;
        if (!mate) continue;
        const p = this.project(a.x, a.y + a.height + 0.45, a.z, a.downed);
        if (!p) continue;
        const d = Math.hypot(a.x - cam.x, a.z - cam.z);
        out.push({
          id: `a${a.id}`,
          cls: a.downed ? 'down' : 'mate',
          text: d < 26 || a.downed ? a.name : '',
          x: p.x,
          y: p.y,
          alpha: Math.hypot(p.x - innerWidth / 2, p.y - innerHeight / 2) < 90 && !a.downed ? 0.35 : 1,
        });
      }
      m.world.def.zones.forEach((z, i) => {
        // A contract of the night shift may ask for kills out of one of them
        const s = m.state.zones?.[i] ?? (this.desk?.zone === i ? { owner: me.team } : null);
        if (!s) return;
        const p = this.project(z.x, z.y + 2.6, z.z, true);
        if (p)
          out.push({
            id: `z${i}`,
            cls: 'z',
            text: 'ABC'[i],
            x: p.x,
            y: p.y,
            color: s.owner < 0 ? '#f5f7f8' : s.owner === me.team ? hex(pal.ally) : hex(pal.foe),
            alpha: Math.hypot(p.x - innerWidth / 2, p.y - innerHeight / 2) < 80 ? 0.35 : 0.95,
          });
      });
      const at =
        m.state.quest?.at ??
        (this.course && this.d.cfg.mode === 'parcours' && !this.course.done ? this.course.rings[this.course.next] : null);
      if (at) {
        const d = Math.hypot(at[0] - cam.x, at[2] - cam.z);
        const p = d > 4 ? this.project(at[0], at[1] + (this.course ? 0 : 2.3), at[2], true) : null;
        if (p) out.push({ id: 'job', cls: 'ping', text: `${Math.round(d)} m`, x: p.x, y: p.y, alpha: 0.95 });
      }
    }
    for (const q of [...this.pings]) {
      q.t -= dt;
      if (q.t <= 0) this.pings.splice(this.pings.indexOf(q), 1);
      const p = this.project(...q.p, true);
      if (p)
        out.push({
          id: `p${q.id}`,
          cls: q.foe ? 'foe' : 'ping',
          text: `${Math.round(Math.hypot(q.p[0] - cam.x, q.p[2] - cam.z))} m`,
          x: p.x,
          y: p.y,
          alpha: Math.min(1, q.t),
        });
    }
    this.dmg = this.dmg.filter((d) => (d.age += dt) < 0.8);
    this.dmg.forEach((d) => {
      const p = this.project(d.p[0], d.p[1] + 0.25 + d.age * 0.5, d.p[2], false);
      if (p)
        out.push({
          id: `d${d.id}`,
          cls: d.head ? 'dmg head' : 'dmg',
          text: String(d.n),
          x: p.x + 34,
          y: p.y - 14,
          alpha: clamp((0.8 - d.age) * 4, 0, 1),
        });
    });
    this.hud.setMarks(out);
  }

  private radar(): void {
    const { me, match: m, hud } = this;
    const c = this.stage.camera;
    const x = me.alive ? me.x : c.position.x;
    const z = me.alive ? me.z : c.position.z;
    const y = me.alive ? me.y : c.position.y - 1.6;
    const pal = this.stage.cast.palette;
    const b: Blip[] = [];
    if (this.desk) b.push(...this.desk.blips(y));
    m.world.def.zones.forEach((q, i) => {
      const s = m.state.zones?.[i];
      if (s)
        b.push({
          x: q.x,
          z: q.z,
          dy: q.y - y,
          kind: 'zone',
          label: 'ABC'[i],
          color: s.owner < 0 ? '#46586a' : s.owner === me.team ? hex(pal.ally) : hex(pal.foe),
        });
    });
    const jam = m.arsenal.jammed(me);
    for (const u of m.arsenal.units) {
      const o = m.actors.get(u.by);
      if (!o || u.kind === 'gunship' || (u.kind === 'wingman' && o === me)) continue;
      const foe = m.hostile(me, o);
      const p = m.arsenal.unitAt(u, [0, 0, 0]);
      if (!foe || !jam) b.push({ x: p[0], z: p[2], dy: p[1] - 1 - y, kind: foe ? 'foe' : 'ally', yaw: u.yaw });
    }
    for (const a of m.actors.values()) {
      if (a === me || !a.alive) continue;
      if (!m.hostile(me, a)) b.push({ x: a.x, z: a.z, dy: a.y - y, kind: 'ally', yaw: a.yaw });
      else if (
        (!jam && (a.marked > 0 || m.arsenal.reveals(me, a))) ||
        (a.kind === 'zombie' && (Math.hypot(a.x - x, a.z - z) < 30 || (m.state.left ?? 99) <= 5)) ||
        (m.clock - this.pulseAt < PULSE.time && Math.hypot(a.x - x, a.z - z) < PULSE.range)
      )
        b.push({ x: a.x, z: a.z, dy: a.y - y, kind: 'foe' });
    }
    const q =
      m.state.quest?.at ?? (this.course && !this.course.done && this.course.rings.length ? this.course.rings[this.course.next] : null);
    if (q) b.push({ x: q[0], z: q[2], dy: q[1] - y, kind: 'job' });
    for (const p of this.pings) b.push({ x: p.p[0], z: p.p[2], dy: 0, kind: p.foe ? 'foe' : 'ping' });
    hud.drawRadar(x, z, c.rotation.y, b, { ally: hex(pal.ally), foe: hex(pal.foe) });
  }

  table(): { head: string[]; rows: BoardRow[] } {
    const m = this.match;
    const team = TEAM_MODES.has(this.d.cfg.mode);
    const z = this.d.cfg.mode === 'zombies';
    const ping = (id: string) => this.d.session?.members.find((x) => x.id === id)?.ping ?? 0;
    const list = [...m.actors.values()]
      .filter((a) => a.kind !== 'zombie')
      .sort(
        (a, b) =>
          (team ? (a.team === this.me.team ? 0 : 1) - (b.team === this.me.team ? 0 : 1) : 0) || b.score - a.score || b.kills - a.kills
      );
    return {
      head: [
        t('s_name'),
        z ? t('s_cash') : t('s_score'),
        t('s_kills'),
        t('s_deaths'),
        t('s_assists'),
        ...(this.d.session ? [t('s_ping')] : []),
      ],
      rows: list.map((a) => ({
        name: a.name,
        me: a === this.me,
        cells: [
          z ? fmt(a.points) : a.score,
          a.kills,
          a.deaths,
          a.assists,
          ...(this.d.session ? [a.kind === 'bot' ? 'Bot' : ping(a.id) || '–'] : []),
        ],
        side: team ? (a.team === this.me.team ? 'a' : 'b') : undefined,
      })),
    };
  }

  // ---- end --------------------------------------------------------------------------

  private end(): void {
    this.done = true;
    const { me, d } = this;
    const mode = d.cfg.mode;
    const w = this.winner;
    const won = w.won ?? (typeof w.w === 'number' ? w.w === me.team : w.w === me.id);
    this.stage.audio.ui(won ? 'win' : 'lose');
    this.d.input.active = false;
    d.onOver({
      map: d.cfg.mapId,
      mode,
      kills: me.kills,
      deaths: me.deaths,
      assists: me.assists,
      heads: this.stats.heads,
      shots: me.shots,
      hits: me.hits,
      won,
      seconds: this.stats.live,
      bestStreak: this.stats.best,
      topSpeed: this.player.topSpeedKmh,
      round: mode === 'zombies' ? this.match.state.round : 0,
      slideKills: this.stats.slide,
      airKills: this.stats.air,
      weaponKills: this.stats.weapons,
      winner: w.w,
      draw: w.w === null && w.won === undefined,
      escaped: mode === 'zombies' && !!w.won,
      time: this.finished?.time ?? null,
      best: this.finished?.best ?? false,
      ghost: this.finished?.best ? (this.course?.record ?? null) : null,
      run: this.finished ? (this.course?.record ?? null) : null,
      night: this.desk?.report(!!w.won) ?? null,
    });
  }
  /** Saves the best run of a normal course or the course of the day. */
  dispose(): void {
    this.hud.show(false);
    this.hud.reset();
    this.stage.cast.clear();
    this.stage.props.clear();
    this.desk?.dispose();
    this.stage.supports.clear();
    this.stage.audio.units([]);
    this.stage.fx.clear();
    this.stage.hands.root.visible = false;
    this.stage.audio.motion(0, false, 'concrete');
    this.stage.audio.onCaption = undefined;
    Object.assign(this.stage.renderer.fx, { hurt: 0, grey: 0, speed: 0 });
  }
}

/** Which recorded blast stands for which cause. */
const LOUD: Record<BoomKind, 'grenade' | 'bomber' | 'spit' | 'nuke' | 'slam'> = {
  frag: 'grenade',
  sticky: 'grenade',
  strike: 'bomber',
  shell: 'grenade',
  unit: 'grenade',
  bomber: 'bomber',
  spit: 'spit',
  nuke: 'nuke',
  slam: 'slam',
  mine: 'grenade',
  phoenix: 'nuke',
};
const SPARK: Record<AmmoMod, number> = { fire: 0xff7a1f, frost: 0x9fe8ff, shock: 0x7db4ff, blast: 0xffb050 };

/** Shots of an upgraded gun by its tier. */
const TIER_COLOR = [0xffc27a, 0xffc21a, 0x4f9bff, 0xff5a2a];

/** Input of someone who may not move yet. */
const STILL = {
  moveX: 0,
  moveY: 0,
  isDown: () => false,
  stepPressed: () => false,
  hasBufferedJump: () => false,
  consumeBufferedJump: () => {},
};
