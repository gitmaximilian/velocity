import * as THREE from 'three';
import { lifeShow } from '../view/SkinLife';
import { Spree } from './Feel';
import { setLang, fmt, lap, t, tx } from '../i18n';
import { getMap, PLAYABLE } from '../maps';
import { accentOf } from '../maps/accents';
import type { Session } from '../net/Session';
import { cleanCode, roomCode, WebTransport } from '../net/Transport';
import { Hud } from '../ui/Hud';
import { cash, Market } from '../ui/Market';
import { keyFor, readLayout } from '../ui/keys';
import { Menu, type MenuHost, type Screen } from '../ui/Menu';
import { Overlays } from '../ui/Overlays';
import { Touch } from '../ui/Touch';
import { Stage } from '../view/Stage';
import { NIGHT, PEOPLE } from '../view/people/parts';
import { order } from '../view/people/wardrobe';
import { Studio } from '../view/Studio';
import { buildSleeve } from '../view/Arms';
import { buildKnife } from '../view/Knife';
import { buildWeapon, disposeModel } from '../view/WeaponModel';
import { InputManager } from './InputManager';
import type { Play, PlayResult } from './Play';
import { applyMatch, outfitOf, refreshGoals, type Reward } from './Progression';
import { damp } from './Rng';
import { decodeRun, encodeRun, type Rival } from './runLink';
import { saveRun } from './runs';
import { BRANCHES, branchPrice, buyBranch, scrapOf, type Branch, type Tally } from './Workshop';
import { restore, snapshot } from '../modes/nightSave';
import {
  classOf,
  kitOf,
  loadLoadout,
  loadNight,
  loadPick,
  loadProgress,
  loadSettings,
  partsOf,
  saveLoadout,
  saveNight,
  savePick,
  saveProgress,
  saveSettings,
  type SavedRun,
} from './Storage';
import type { MatchConfig } from './types';

const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));
/** Chrome refuses a new lock for 1.25 s after Escape. */
const LOCK_REST = 1500;
/** The hint waits this long, in seconds, so it does not flash up while the browser is still answering. */
const LOOSE_HINT = 0.3;
/** No hint on a phone, which counts as a mouse until the first touch. */
const MOUSE = matchMedia('(any-pointer: fine)');
const today = (): number => Math.floor(Date.now() / 86400000);

/** Ties menu, match, network and storage together. */
export class App implements MenuHost {
  public settings = loadSettings();
  public loadout = loadLoadout();
  public progress = loadProgress();
  public session: Session | null = null;
  public book = loadNight();
  public pick: MatchConfig = loadPick(this.progress.totals.matches > 0, PLAYABLE);
  public hasCustom = false;
  public play_: Play | null = null;
  public readonly stage: Stage;
  public readonly input: InputManager;
  private hud: Hud;
  private menu: Menu;
  private over: Overlays;
  private touch: Touch;
  private shop: Market;
  private code = '';
  private last = 0;
  private orbit = 0.7;
  private shown = '';
  private previewT = 0;
  private gun: THREE.Group | null = null;
  private gunSpin = 0;
  private gunDrag = 0;
  private gunPins: THREE.Vector3[] = [];
  private pin = new THREE.Vector3();
  private studio = new Studio();
  private daily: number | null = null;
  private rival: Rival | null = null;
  private busy = false;
  private offering = false;
  private looseT = 0;
  private relock = 0;
  /** The browser has captured the mouse before, so a refusal is only for now. */
  private captured = false;
  /** The game itself let go of the mouse, to open the market. */
  private spree = new Spree();
  private released = false;
  private editing: { frame(dt: number): void } | null = null;

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    setLang(this.settings.lang);
    refreshGoals(this.progress);
    // Whoever left a night shift open finds it right away
    const open = this.saved().sort((a, b) => b.at - a.at)[0];
    if (open && this.pick.mode === 'zombies') this.pick.mapId = open.cfg.mapId;
    this.stage = new Stage(canvas);
    this.input = new InputManager(canvas, this.settings.bindings);
    this.hud = new Hud(ui);
    this.touch = new Touch(ui, this.input, this.hud);
    this.shop = new Market(ui);
    this.menu = new Menu(ui, this);
    this.over = new Overlays(ui);
    this.apply();
    void readLayout();

    this.stage.audio.prepare();
    const wake = () => {
      const first = !this.stage.audio.ctx;
      this.stage.audio.unlock();
      if (first && this.stage.audio.ctx) {
        this.stage.sound();
        if (!this.play_) this.stage.audio.music?.set('menu');
      }
    };
    addEventListener('pointerdown', wake);
    addEventListener('keydown', wake);
    addEventListener('keydown', (e) => {
      const n = Number(/^Digit([1-5])$/.exec(e.code)?.[1]);
      const p = this.play_;
      if (!n || !p || !this.canGear()) return;
      if (this.over.kind === 'classes') this.takeClass(n - 1, true);
      else if (!p.me.alive && !p.paused && !p.done) this.takeClass(n - 1, false);
    });
    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.pointerType === 'mouse') this.input.device = e.pointerType;
      this.touch.el.hidden = !(this.play_ && !this.play_.paused && this.input.device === 'touch');
    });
    this.input.onLockChange = (on) => {
      if (on) this.captured = true;
      else if (this.released) {
        this.released = false;
        // Closed again before the browser had even let go
        if (!this.shop.open && this.loose) void this.lock();
        return;
      }
      if (on && this.shop.open) {
        this.letGo();
        return;
      }
      // Granted too late, the menu is open again
      if (on && !this.busy && !this.input.active) this.input.exitPointerLock();
      if (!on && this.play_ && !this.play_.done && !this.busy && this.input.active) this.pause();
    };
    this.input.onAction = (a) => {
      if (!this.play_ || this.play_.done || this.busy) return;
      if (a === 'loadout' && this.play_.night) {
        if (!this.play_.paused) this.market(!this.shop.open);
        return;
      }
      if (a === 'pause' || (a === 'loadout' && (!this.play_.paused || this.over.kind === 'classes'))) {
        if (this.play_.paused) {
          if (this.over.kind === 'pause' || this.over.kind === 'classes') this.resume();
        } else {
          this.pause();
          if (a === 'loadout' && this.canGear()) this.chooseClass();
        }
      }
    };
    this.input.onLoose = () => {
      if (this.loose) void this.lock();
    };
    // Browsers release the mouse with Escape. Without a lock the game has to listen itself.
    this.input.onEscape = () => {
      if (!this.play_ || this.play_.done || this.busy) return;
      if (this.shop.open) this.market(false);
      else if (this.menu.inGame) this.screen('home');
      else if (this.over.kind === 'settings') {
        // A name typed so far counts
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        this.pause();
      } else this.input.onAction?.('pause');
    };
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.input.exitPointerLock();
      this.over.toast(t('crashed'), { label: t('reload'), run: () => location.reload() }, 0);
    });
    addEventListener('pointermove', (e) => {
      if (this.gun && e.buttons & 1 && (e.target as Element).closest?.('.bench, #game')) this.gunDrag += e.movementX * 0.008;
    });
    document.addEventListener('visibilitychange', () => this.visibility());
    this.backgroundTimer();
    // Fetch the match code while the menu is being read
    setTimeout(() => void import('./Play'), 1500);
    addEventListener('pagehide', () => this.session?.leave());

    this.preview(true);
    this.menu.show(true);
    requestAnimationFrame(this.loop);
    void this.boot();
  }
  private async boot(): Promise<void> {
    const url = new URL(location.href);
    const room = url.searchParams.get('room');
    if (room) {
      url.searchParams.delete('room');
      history.replaceState(null, '', url);
      this.joinRoom(room);
    }
    if (url.hash.startsWith('#run=')) {
      const run = await decodeRun(url.hash.slice(5));
      history.replaceState(null, '', url.pathname + url.search);
      if (run) {
        this.rival = run;
        Object.assign(this.pick, { mode: 'parcours', mapId: run.map });
        this.menu.render();
        this.preview(true);
        this.over.toast(t('rival_toast', { name: run.name, time: lap(run.time) }), { label: t('play'), run: () => this.play() }, 0);
      } else this.over.toast(t('rival_bad'));
    }
    const { restoreCustom } = await import('../maps/custom');
    this.hasCustom = restoreCustom();
    if (this.hasCustom && !this.play_) this.menu.render();
    // The figures take shape while the menu is open, so a match does not have to wait for them
    const { fine } = this.stage.cast;
    setTimeout(() => void order(PEOPLE, fine).then(() => order(NIGHT, fine)), 700);
  }

  // ---- loop -------------------------------------------------------------------

  private loop = (now: number): void => {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.25, (now - this.last) / 1000 || 0.016);
    this.last = now;
    this.tick(dt);
  };
  /** One picture. Tests call this directly to be independent of the screen's rate. */
  tick(dt: number): void {
    if (this.busy) {
      this.session?.update(dt, false);
      this.input.endFrame();
      return;
    }
    this.stage.renderer.adapt(dt);
    this.looseT = this.loose && !this.input.free && MOUSE.matches ? this.looseT + dt : 0;
    this.hud.grab(this.looseT > LOOSE_HINT);
    if (this.play_) {
      this.play_.frame(dt);
      if (this.shop.open && !this.play_.canShop) this.market(false);
      this.shop.frame(dt);
      // The class can be changed with the number keys until the next life starts
      const offer = !this.play_.me.alive && !this.play_.done && this.play_.match.state.phase === 'live' && this.canGear();
      if (offer !== this.offering) {
        this.offering = offer;
        this.offerClasses();
      }
    } else {
      this.input.poll();
      this.session?.update(dt, false);
      if (this.editing) this.editing.frame(dt);
      else this.menuView(dt);
    }
    this.spinGun(dt);
    this.input.endFrame();
  }
  private menuView(dt: number): void {
    if (this.previewT > 0) {
      this.previewT -= dt;
      if (this.previewT <= 0) this.preview(true);
    }
    const c = this.stage.camera;
    const p = this.stage.def!.previewCamera;
    if (!this.settings.reducedMotion) this.orbit += dt * 0.022;
    if (this.gun) {
      lifeShow(dt, this.settings.reducedMotion);
      // Same light on every map: the sun stands behind the left shoulder
      c.position.set(0, 30, 0);
      c.rotation.set(0, this.stage.map.sunYaw + 0.75, 0);
    } else c.position.set(Math.cos(this.orbit) * p.radius, p.height, Math.sin(this.orbit) * p.radius * 0.8);
    // The list covers the left, so the map sits right of the middle
    if (!this.gun) {
      c.lookAt(0, p.lookY, 0);
      c.rotateY(innerWidth > 900 && this.menu.screen === 'home' ? 0.13 : 0);
    }
    if (Math.abs(c.fov - 50) > 0.1) {
      c.fov = 50;
      c.updateProjectionMatrix();
    }
    this.stage.world.updateMovers(this.stage.time);
    this.stage.cast.clear();
    this.stage.draw(dt);
    this.stage.audio.music?.set('menu');
  }
  private backgroundTimer(): void {
    // Browsers pause pictures of hidden tabs. As host the match has to go on for the others.
    let w: Worker | null = null;
    let last = 0;
    document.addEventListener('visibilitychange', () => {
      w?.terminate();
      w = null;
      if (!document.hidden || !this.session) return;
      const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 40)'], { type: 'text/javascript' }));
      w = new Worker(url);
      URL.revokeObjectURL(url);
      last = performance.now();
      w.onmessage = () => {
        const now = performance.now();
        const dt = (now - last) / 1000;
        last = now;
        if (this.play_) this.play_.background(dt);
        else this.session?.update(dt, false);
      };
    });
  }
  private visibility(): void {
    if (document.hidden) {
      if (!this.session) this.stage.audio.suspend(true);
      if (this.play_ && !this.play_.done && !this.play_.paused) this.pause();
    } else this.stage.audio.suspend(false);
  }

  // ---- settings -----------------------------------------------------------------

  private apply(): void {
    const s = this.settings;
    this.stage.apply(s);
    this.input.setBindings(s.bindings);
    this.input.still = s.reducedMotion || s.shake <= 0;
    this.input.holdToggles.ads = s.adsToggle;
    this.input.holdToggles.sprint = s.sprintToggle;
    this.hud.apply(s);
    const r = document.documentElement;
    r.style.setProperty('--hud', String(s.hudScale));
    const pal = this.stage.cast.palette;
    r.style.setProperty('--ally', `#${pal.ally.toString(16).padStart(6, '0')}`);
    r.style.setProperty('--foe', `#${pal.foe.toString(16).padStart(6, '0')}`);
    r.classList.toggle('contrast', s.highContrast);
    r.classList.toggle('still', s.reducedMotion);
  }
  changed(what: 'settings' | 'loadout' | 'pick'): void {
    if (what === 'settings') {
      saveSettings(this.settings);
      this.apply();
    } else if (what === 'loadout') {
      saveLoadout(this.loadout);
      saveProgress(this.progress);
      this.session?.setGear(this.kit());
      this.play_?.gearChanged();
      this.showGun();
    } else {
      savePick(this.pick);
      this.session?.setConfig(this.pick);
      if (this.menu.screen === 'home') this.previewT = 0.12;
    }
  }
  sound(k: 'hover' | 'click' | 'back' | 'start'): void {
    this.stage.audio.ui(k);
  }
  capture(cb: (code: string) => void): void {
    this.input.captureNext(cb);
  }

  // ---- menu pictures ----------------------------------------------------------------

  private preview(now: boolean): void {
    const id = this.pick.mapId;
    if (!now) return;
    if (this.shown !== id) {
      this.shown = id;
      this.stage.load(getMap(id), this.pick.time);
    } else if (this.stage.daytime !== this.pick.time) this.stage.setTime(this.pick.time);
  }
  screen(s: Screen): void {
    if (this.menu.inGame) {
      this.menu.inGame = false;
      this.menu.show(false);
      this.showGun(false);
      this.play_!.covered = false;
      this.pause();
      return;
    }
    // Weapons are judged in daylight
    if (s === 'loadout') this.stage.setTime('day');
    else this.preview(true);
    this.showGun(s === 'loadout');
  }
  private showGun(on = this.menu.screen === 'loadout' && !this.menu.el.hidden): void {
    const cam = this.stage.camera;
    if (this.gun) {
      cam.remove(this.gun);
      disposeModel(this.gun);
      this.gun = null;
    }
    // Nobody sees the map behind the white room, so it need not be drawn
    this.stage.map.group.visible = !on;
    if (!on) {
      cam.remove(this.studio.mesh);
      return;
    }
    const id = this.menu.gun;
    const c = this.menu.kit;
    const { kind, skin } = c.knife;
    const { shows } = this.menu;
    const w = shows === 'gun' ? buildWeapon(id, partsOf(c, id), this.progress.skins[id] ?? 0) : null;
    const m = w ? w.group : shows === 'knife' ? buildKnife(kind, skin).group : buildSleeve(outfitOf(this.progress));
    const box = new THREE.Box3().setFromObject(m);
    const mid = box.getCenter(new THREE.Vector3());
    const mag = new THREE.Box3();
    if (w) mag.setFromObject(w.mag);
    m.position.sub(mid);
    // Where the lines from the parts end, in the order of `PINS`
    const at = (y: number, z: number) => new THREE.Vector3(0, y, z).sub(mid);
    this.gunPins = w
      ? [
          at(w.muzzle.y, box.min.z + 0.018),
          at(w.muzzle.y, (box.min.z + w.fore.z) / 2),
          at(w.sightY, w.sightZ),
          w.pistol ? at(w.muzzle.y - 0.03, w.muzzle.z * 0.7) : at(w.fore.y - w.hold[1], w.fore.z),
          mag.isEmpty() ? at(w.magAt.y - 0.02, w.magAt.z) : at(mag.min.y * 0.6 + mag.max.y * 0.4, (mag.min.z + mag.max.z) / 2),
          at(w.muzzle.y - 0.055, -0.045),
        ]
      : [];
    const g = new THREE.Group();
    g.add(m);
    g.userData.size = box.getSize(new THREE.Vector3());
    g.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.frustumCulled = false;
      o.castShadow = o.receiveShadow = false;
      o.renderOrder = o.material.transparent ? 11 : 10;
      o.onBeforeRender = (r) => r.getContext().depthRange(0, 0.06);
      o.onAfterRender = (r) => r.getContext().depthRange(0, 1);
    });
    this.gun = g;
    cam.add(g, this.studio.mesh);
    this.spinGun(0);
  }
  private spinGun(dt: number): void {
    if (!this.gun) return;
    this.gunSpin = damp(this.gunSpin, this.gunDrag, 9, dt);
    const c = this.stage.camera;
    const size = this.gun.userData.size as THREE.Vector3;
    // The gun fills the free space the page leaves for it, whatever the window looks like
    const r = this.menu.view();
    const tan = Math.tan((c.fov * Math.PI) / 360);
    const half = innerHeight / 2;
    const w = Math.max(this.menu.shows === 'gun' ? 0.4 : 0.3, size.z * 1.1);
    const z = Math.max((w * half) / (tan * r.width), (size.y * 1.32 * half) / (tan * r.height));
    const x = (r.left + r.width / 2 - innerWidth / 2) / half;
    const y = 1 - (r.top + r.height / 2) / half;
    const drift = this.settings.reducedMotion ? 0 : Math.sin(this.stage.time * 0.5) * 0.09;
    this.gun.position.set(x * tan * z, y * tan * z, -z);
    this.gun.rotation.set(0.1, Math.PI / 2 - 0.3 + drift + this.gunSpin, 0);
    this.gun.updateMatrix();
    this.studio.fit(c, x, y, size.z / 2 / tan / z, size.y / 2 / tan / z);
    this.menu.pins(
      this.gunPins.map((p) => {
        const v = this.pin.copy(p).applyMatrix4(this.gun!.matrix);
        const k = half / (tan * -v.z);
        return [innerWidth / 2 + v.x * k, half - v.y * k];
      })
    );
  }

  // ---- matches --------------------------------------------------------------------------

  play(): void {
    this.sound('start');
    this.daily = null;
    if (this.session && !this.session.isHost) return;
    if (this.session?.live) this.session.toLobby();
    // Alone on a map there would be nobody to play against
    if (!this.session) this.pick.bots = Math.max(1, this.pick.bots);
    void this.start({ ...this.pick, seed: Math.floor(Math.random() * 1e9) });
  }
  tutorial(): void {
    void this.start({ mapId: 'academy', mode: 'tutorial', difficulty: 'recruit', bots: 0, time: 'day', seed: 1 });
  }
  range(): void {
    void this.start({ mapId: 'range', mode: 'range', difficulty: 'recruit', bots: 0, time: 'day', seed: 1 });
  }
  dailyRun(): void {
    this.daily = today();
    void this.start({
      mapId: PLAYABLE[today() % PLAYABLE.length],
      mode: 'parcours',
      difficulty: 'mercenary',
      bots: 0,
      time: this.pick.time,
      seed: today(),
    });
  }

  // ---- night shifts ----------------------------------------------------------------------

  private kit() {
    return kitOf(classOf(this.loadout), this.book.shop, this.progress.skins, this.loadout.night);
  }
  /** Runs to go on with, on maps that still exist. */
  saved(): SavedRun[] {
    return Object.values(this.book.runs).filter((r) => (PLAYABLE as readonly string[]).includes(r.cfg.mapId));
  }
  savedOn(map: MatchConfig['mapId']): SavedRun | null {
    return this.saved().find((r) => r.cfg.mapId === map) ?? null;
  }
  /** Alone, every round begins with a copy of the run. */
  private keepRun(): void {
    const p = this.play_;
    if (!p?.night || this.session || p.done || p.match.cfg.mapId === 'custom') return;
    const save = p.night.save();
    // Nothing is lost with the first round
    if (save.round < 2) return;
    const { cfg } = p.match;
    const data = snapshot(p.match);
    if (!data) return;
    this.book.runs[cfg.mapId] = { ...save, cfg: { ...cfg }, at: Date.now(), data };
    saveNight(this.book);
  }
  /** Pays for a run that is over and forgets its copy. */
  private settle(map: MatchConfig['mapId'], tally: Tally): number {
    const { total } = scrapOf(tally);
    if (!this.session) delete this.book.runs[map];
    this.book.scrap += total;
    saveNight(this.book);
    return total;
  }
  continueRun(): void {
    const run = this.savedOn(this.pick.mapId);
    if (!run || this.session) return;
    this.sound('start');
    this.daily = null;
    void this.start({ ...run.cfg }, run);
  }
  /** Ends the copy on this map, if there is one, and begins from the first round. */
  newRun(): void {
    const run = this.session ? null : this.savedOn(this.pick.mapId);
    if (!run) return this.play();
    this.over.toast(
      t('n_new_sure', { n: run.round, s: fmt(scrapOf(run.tally).total) }),
      {
        label: t('n_new'),
        run: () => {
          // Another click, or a run that began meanwhile
          if (this.play_ || this.busy || this.savedOn(run.cfg.mapId) !== run) return;
          this.over.toast(t('n_paid', { n: fmt(this.settle(run.cfg.mapId, run.tally)) }));
          this.play();
        },
      },
      8000
    );
  }
  /** The branch with the lowest price, when there is enough scrap for it. */
  private cheapest(): Branch | null {
    const { shop, scrap } = this.book;
    const open = BRANCHES.map((b) => ({ b, cost: branchPrice(b, shop[b] ?? 0) ?? Infinity })).sort((x, y) => x.cost - y.cost)[0];
    return open.cost <= scrap ? open.b : null;
  }
  forge(b: Branch): boolean {
    const next = buyBranch(this.book.scrap, this.book.shop, b);
    this.stage.audio.ui(next ? 'buy' : 'deny');
    if (!next) return false;
    Object.assign(this.book, next);
    saveNight(this.book);
    this.session?.setGear(this.kit());
    return true;
  }

  private async start(cfg: MatchConfig, run: SavedRun | null = null): Promise<void> {
    if (this.busy) return;
    const ses = this.session;
    void this.lock();
    await this.build(cfg);
    this.play_!.begin();
    // A copy from an older version may not fit any more. Then it simply is a new run
    if (run && restore(this.play_!.match, run.data)) this.play_!.night?.resume(run);
    else this.play_!.openShift();
    if (ses?.isHost) ses.launch(this.play_!.match);
    await this.prime();
    this.enter();
  }
  private async build(cfg: MatchConfig): Promise<void> {
    this.shutMarket();
    this.busy = true;
    this.input.active = false;
    this.input.releaseAll();
    this.over.close();
    this.menu.show(false);
    this.showGun(false);
    this.play_?.dispose();
    this.play_ = null;
    this.over.loading(cfg.mapId);
    await frame();
    await frame();
    const { Play: Round } = await import('./Play');
    this.stage.load(getMap(cfg.mapId), cfg.time);
    this.shown = cfg.mapId;
    this.play_ = new Round({
      stage: this.stage,
      input: this.input,
      hud: this.hud,
      settings: this.settings,
      loadout: this.loadout,
      progress: this.progress,
      cfg,
      session: this.session,
      daily: this.daily,
      rival: this.rivalFor(cfg),
      onOver: (r) => this.finished(r),
      shop: this.book.shop,
      onRound: () => this.keepRun(),
      onHurt: () => this.settings.marketShut && this.market(false),
    });
    if (this.play_.night)
      this.play_.night.onWare = (ware) => {
        this.shop.bought(ware);
        this.stage.audio.bought(this.spree.buy(performance.now() / 1000));
      };
  }
  /** Preparing only saves time. If it fails, the match starts all the same. */
  private async prime(): Promise<void> {
    await this.play_!.prime().catch((e) => console.error(e));
  }
  private enter(): void {
    this.over.loading(null);
    this.busy = false;
    this.last = performance.now();
    this.resume();
  }

  /** A mouse player is in a running match, but the mouse is not captured. */
  private get loose(): boolean {
    const { input, play_: p } = this;
    return !!p && !p.paused && !p.done && !this.busy && !this.shop.open && input.active && !input.pointerLocked && input.device === 'mouse';
  }
  private letGo(): void {
    if (!this.input.pointerLocked) return;
    this.released = true;
    this.input.exitPointerLock();
  }
  /** Opens or closes the market over the running night. The mouse comes free for it and goes back afterwards. */
  private market(on: boolean): void {
    const p = this.play_;
    const { shop, input } = this;
    if (on === shop.open || !p) return;
    if (!on) {
      this.shutMarket();
      if (!p.paused && !p.done && !input.pointerLocked) void this.lock();
      return;
    }
    if (!p.canShop) {
      this.sound('back');
      this.hud.banner(t('mk_closed'));
      return;
    }
    input.page = (code, down) => shop.code(code, down);
    const pad = input.device === 'pad';
    const key = (a: 'loadout' | 'skip') => (pad ? { loadout: 'B', skip: 'Y' }[a] : keyFor(this.settings.bindings, a, false));
    shop.show(
      {
        view: () => p.stall(),
        buy: (ware) => p.buy(ware),
        next: () => p.next(),
        close: () => this.market(false),
        sound: (k) => this.stage.audio.ui(k),
      },
      { accent: `#${accentOf(p.match.cfg.mapId).main.toString(16).padStart(6, '0')}`, market: key('loadout'), next: key('skip') }
    );
    this.letGo();
  }
  private shutMarket(): void {
    this.shop.hide();
    this.input.page = null;
  }
  /**
   * Browsers want a click or a key just before. A guest has none, because the host starts the match, and nobody
   * gets a new lock right after Escape. Only a refusal without such a reason is final, as in an embedded page.
   */
  private async lock(): Promise<void> {
    const { input } = this;
    if (input.device !== 'mouse') return;
    const fair = (navigator.userActivation?.isActive ?? true) && document.hasFocus() && performance.now() - input.leftAt > LOCK_REST;
    // Another click may have got it in the meantime
    if ((await input.lock()) || input.pointerLocked) return;
    if (fair && !this.captured) {
      input.free = true;
      return;
    }
    clearTimeout(this.relock);
    this.relock = window.setTimeout(() => this.loose && !input.free && void this.lock(), LOCK_REST);
  }
  private resume(): void {
    const p = this.play_;
    if (!p) return;
    this.over.close();
    p.paused = false;
    this.input.releaseAll();
    this.input.active = true;
    this.touch.el.hidden = this.input.device !== 'touch';
    if (!this.input.pointerLocked) void this.lock();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  private canGear(): boolean {
    return !!this.play_ && !['gunladder', 'zombies', 'tutorial', 'parcours'].includes(this.play_.match.cfg.mode);
  }
  private pause(): void {
    const p = this.play_;
    if (!p || p.done) return;
    this.shutMarket();
    p.paused = true;
    this.input.active = false;
    this.input.releaseAll();
    this.input.exitPointerLock();
    this.touch.el.hidden = true;
    const mode = p.match.cfg.mode;
    this.over.pause({
      where: `${this.daily !== null ? t('daily_run') : tx(`m_${mode}`)}, ${tx(`map_${p.match.cfg.mapId}`)}`,
      board: p.table(),
      resume: () => this.resume(),
      settings: () => this.over.settings(this.menu.settings_(true), () => this.pause()),
      restart: this.session
        ? null
        : mode === 'parcours'
          ? () => {
              p.restartRun();
              this.resume();
            }
          : () => {
              if (p.night) this.settle(p.match.cfg.mapId, p.night.report(false).tally);
              void this.start({ ...p.match.cfg });
            },
      loadout: this.canGear() ? () => this.chooseClass() : null,
      quit: () => this.quit(),
    });
  }
  private offerClasses(): void {
    this.hud.classes(this.offering ? { names: this.loadout.classes.map((c) => c.name), active: this.loadout.active } : null);
  }
  private chooseClass(): void {
    this.over.classes(
      this.loadout,
      this.progress.skins,
      (i) => this.takeClass(i, true),
      () => this.gear(),
      () => this.pause()
    );
  }
  private takeClass(i: number, close: boolean): void {
    const p = this.play_!;
    if (i !== this.loadout.active) {
      this.loadout.active = i;
      this.changed('loadout');
      this.sound('click');
      if (p.me.alive && p.match.state.phase === 'live' && p.match.cfg.mode !== 'range')
        this.over.toast(t('class_next', { name: classOf(this.loadout).name }), undefined, 2500);
    }
    this.offerClasses();
    if (close) this.resume();
  }
  /** Class editor on top of the running match. */
  private gear(): void {
    this.over.close();
    this.menu.inGame = true;
    this.menu.screen = 'loadout';
    this.play_!.covered = true;
    this.menu.show(true);
    this.showGun(true);
  }
  private quit(): void {
    if (this.session) {
      if (this.session.isHost) this.session.toLobby();
      else return this.leaveRoom();
    }
    this.toMenu(this.session ? 'room' : 'home');
  }
  private toMenu(s: Screen): void {
    this.shutMarket();
    const p = this.play_;
    // Alone the copy of the round waits in the menu. In a room there is none, so the scrap is paid now
    if (this.session && p?.night && !p.done) this.settle(p.match.cfg.mapId, p.night.report(false).tally);
    this.play_?.dispose();
    this.play_ = null;
    this.over.close();
    this.input.active = false;
    this.input.releaseAll();
    this.input.exitPointerLock();
    this.input.free = false;
    this.touch.el.hidden = true;
    this.shown = '';
    this.preview(true);
    this.menu.inGame = false;
    this.menu.screen = s;
    this.menu.show(true);
  }

  private finished(r: PlayResult): void {
    const p = this.play_!;
    const cfg = p.match.cfg;
    this.shutMarket();
    this.input.active = false;
    this.input.exitPointerLock();
    this.touch.el.hidden = true;
    if (this.menu.inGame) {
      this.menu.inGame = false;
      this.menu.show(false);
      this.showGun(false);
      p.covered = false;
    }
    let reward: Reward | null = null;
    if (cfg.mode === 'tutorial') {
      this.settings.tutorialDone = true;
      saveSettings(this.settings);
      this.toMenu('home');
      this.over.toast(t('tut_done'));
      return;
    }
    saveRun(this.progress, r, this.daily);
    const night = r.night;
    if (night) Object.assign(r, { shift: night.tally.shifts, points: night.earned });
    reward = applyMatch(this.progress, r);
    const scrap = night ? this.settle(cfg.mapId, night.tally) : 0;
    saveProgress(this.progress);
    const ses = this.session;
    const by = typeof r.winner === 'string' ? p.match.actors.get(r.winner)?.name : undefined;
    const title =
      r.time !== null
        ? lap(r.time)
        : cfg.mode === 'zombies'
          ? t('nr_over', { n: r.round })
          : r.draw
            ? t('draw')
            : t(r.won ? 'win' : 'lose');
    const [a, b] = p.match.state.teams;
    const us = p.me.team === 1 ? 1 : 0;
    const where = `${this.daily !== null ? t('daily_run') : tx(`m_${cfg.mode}`)}, ${tx(`map_${cfg.mapId}`)}`;
    const rival = this.rivalFor(cfg);
    const extra =
      r.time !== null && rival
        ? t(r.time < rival.time ? 'rival_ahead' : 'rival_behind', { name: rival.name, d: lap(Math.abs(rival.time - r.time)) })
        : r.time !== null
          ? r.best
            ? t('new_best')
            : `${t('best')}: ${lap(this.bestTime(cfg))}`
          : cfg.mode === 'zombies'
            ? t(r.escaped ? 'escaped' : 'over')
            : a + b > 0
              ? `${us ? b : a} : ${us ? a : b}`
              : by && !r.won
                ? `${t('leader')}: ${by}`
                : '';
    const guest = !!ses && !ses.isHost;
    const next = PLAYABLE[(PLAYABLE.indexOf(cfg.mapId as 'yard') + 1) % PLAYABLE.length];
    this.over.result({
      title,
      sub: extra ? `${where}. ${extra}` : where,
      tone: r.time !== null || r.draw ? '' : r.won || r.escaped ? 'won' : 'lost',
      progress: this.progress,
      ...p.table(),
      reward,
      night: night && { ...night, scrap, can: this.cheapest() },
      stats: night
        ? [
            [t('nr_earned'), cash(night.earned)],
            [t('s_kills'), fmt(r.kills)],
            [t('s_acc'), `${fmt((r.hits / Math.max(1, r.shots)) * 100)} %`],
          ]
        : [
            [t('s_acc'), `${fmt((r.hits / Math.max(1, r.shots)) * 100)} %`],
            [t('s_streak'), fmt(r.bestStreak)],
            [t('s_speed'), `${fmt(r.topSpeed)} km/h`],
          ],
      actions: guest
        ? [{ label: t('room_leave'), run: () => this.leaveRoom() }]
        : [
            {
              label: t('again'),
              lead: true,
              run: () => (ses ? this.play() : void this.start({ ...cfg, seed: this.daily ?? Math.floor(Math.random() * 1e9) })),
            },
            ...(night ? [{ label: t('workshop'), run: () => this.toMenu('workshop') }] : []),
            ...(this.daily === null && cfg.mapId !== 'custom' && !night
              ? [
                  {
                    label: `${t('next_map')}: ${tx(`map_${next}`)}`,
                    run: () => {
                      this.pick.mapId = next;
                      this.changed('pick');
                      this.play();
                    },
                  },
                ]
              : []),
            ...(r.run && this.daily === null && cfg.mapId !== 'custom'
              ? [{ label: t('run_share'), run: () => void this.shareRun(r) }]
              : []),
            { label: t(ses ? 'to_room' : 'to_menu'), run: () => this.quit() },
          ],
    });
  }
  private rivalFor(cfg: MatchConfig): Rival | null {
    return this.daily === null && cfg.mode === 'parcours' && this.rival?.map === cfg.mapId ? this.rival : null;
  }
  private async shareRun(r: PlayResult): Promise<void> {
    const code = await encodeRun({ map: r.map as Rival['map'], name: this.settings.playerName, time: r.time!, path: r.run! });
    const url = `${location.origin}${location.pathname}#run=${code}`;
    await navigator.clipboard.writeText(url).then(
      () => this.over.toast(t('copied')),
      () => this.over.toast(t('copy_fail'))
    );
  }
  private bestTime(cfg: MatchConfig): number {
    return (this.daily !== null ? this.progress.dailyRun.time : this.progress.maps[cfg.mapId]?.parcours) ?? 0;
  }

  // ---- rooms ------------------------------------------------------------------------------

  invite(): string {
    return `${location.origin}${location.pathname}?room=${this.code}`;
  }
  createRoom(): void {
    void this.open(null);
  }
  joinRoom(code: string): void {
    void this.open(code);
  }
  private async open(join: string | null): Promise<void> {
    const { Session } = await import('../net/Session');
    this.session?.leave();
    this.code = join ? cleanCode(join) : roomCode();
    let id = sessionStorage.getItem('velocity.id');
    if (!id) sessionStorage.setItem('velocity.id', (id = `p${crypto.getRandomValues(new Uint32Array(2)).join('')}`));
    const s = new Session(new WebTransport(id, this.code, !join), !join, this.settings.playerName, this.kit(), this.pick);
    this.session = s;
    this.menu.screen = 'room';
    this.menu.render();
    s.onRoster = () => {
      if (!s.isHost) Object.assign(this.pick, s.cfg);
      if (!this.play_ && !this.busy) {
        this.preview(true);
        if (this.menu.screen === 'room' || !s.isHost) this.menu.renderSoft();
      }
    };
    s.onStart = async (sync) => {
      this.daily = null;
      await this.build(sync.cfg);
      if (this.session !== s) return;
      s.follow(this.play_!.match);
      await this.prime();
      if (this.session !== s || !this.play_) return;
      this.enter();
    };
    s.onLobby = () => this.toMenu('room');
    s.onHost = () => this.over.toast(t('new_host', { name: this.settings.playerName }));
    s.onRefuse = () => {
      const lost = s.error === 'lost';
      if (this.play_ || this.busy) this.toMenu('room');
      this.session = null;
      this.menu.render();
      this.over.toast(tx(`e_${s.error}`), lost ? { label: t('rejoin'), run: () => this.joinRoom(this.code) } : undefined, lost ? 0 : 6000);
    };
  }
  leaveRoom(): void {
    this.session?.leave();
    this.session = null;
    if (this.play_) this.toMenu('home');
    else this.menu.go('room');
  }

  // ---- editor ---------------------------------------------------------------------------------

  editor(): void {
    void import('../editor/Editor').then(({ Editor }) => {
      this.menu.show(false);
      const e = new Editor(document.getElementById('ui')!, {
        stage: this.stage,
        close: () => {
          this.editing = null;
          this.shown = '';
          this.toMenu('home');
        },
        test: () => {
          this.editing = null;
          this.hasCustom = true;
          Object.assign(this.pick, { mapId: 'custom', mode: 'tdm' });
          this.play();
        },
      });
      this.editing = e;
    });
  }
}
