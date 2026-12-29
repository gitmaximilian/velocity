import * as THREE from 'three';
import { Audio } from '../audio/Audio';
import type { Settings } from '../core/Storage';
import type { TimeOfDay } from '../core/types';
import type { MapDefinition } from '../maps/MapTypes';
import { World } from '../maps/World';
import { Cast, PALETTES } from './Cast';
import { Effects } from './Effects';
import { lens } from './Lens';
import { MapView } from './MapView';
import { NightView } from './NightView';
import { Props } from './Props';
import { Supports } from './Supports';
import { Renderer } from './Renderer';
import { BowView } from './BowView';
import { OwlView } from './OwlView';
import { WonderView } from './WonderView';
import { ViewModel } from './ViewModel';

/** Everything that is drawn or heard. Menu and match share one stage. */
export class Stage {
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 700);
  public readonly renderer: Renderer;
  public readonly world = new World();
  public readonly map: MapView;
  public readonly fx: Effects;
  public readonly cast: Cast;
  public readonly props: Props;
  public readonly night: NightView;
  public readonly wonders: WonderView;
  public readonly bow: BowView;
  public readonly owls: OwlView;
  public readonly supports: Supports;
  public readonly hands: ViewModel;
  public readonly audio = new Audio();
  public time = 0;
  public def: MapDefinition | null = null;
  public daytime: TimeOfDay = 'day';
  private from = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new Renderer(canvas);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.map = new MapView(this.scene, this.renderer.gl);
    this.fx = new Effects(this.scene);
    this.cast = new Cast(this.scene, this.fx);
    this.props = new Props(this.scene);
    this.supports = new Supports(this.scene);
    this.hands = new ViewModel(this.camera);
    this.hands.root.visible = false;
    this.night = new NightView(this.scene, this.fx, this.map, this.hands);
    this.wonders = new WonderView(this.scene, this.fx, this.audio);
    this.bow = new BowView(this.scene, this.fx, this.audio);
    this.owls = new OwlView(this.scene, this.fx, this.cast, this.audio);
    this.renderer.onTier = (t) => this.map.setShadow(t.shadow, t.span);
    this.audio.occlusion = (x, y, z) => {
      const p = this.camera.position;
      this.from.set(x, y, z);
      return this.world.def && !this.world.col.canSee(p.x, p.y, p.z, x, y + 0.3, z) ? 1 : 0;
    };
    addEventListener('resize', () => this.resize());
    this.resize();
  }
  resize(): void {
    this.camera.aspect = innerWidth / Math.max(1, innerHeight);
    this.camera.updateProjectionMatrix();
    this.renderer.resize();
  }
  apply(s: Settings): void {
    this.renderer.auto = s.quality === 'auto';
    const q = s.quality === 'auto' ? this.renderer.best() : s.quality;
    if (q !== this.renderer.level || !this.def) this.renderer.setQuality(q);
    this.renderer.dynamic = s.dynamicRes;
    this.renderer.goal = s.targetFps;
    this.cast.palette = PALETTES[s.colorMode];
    this.cast.fine = q !== 'low';
    this.fx.amount = q === 'low' ? 0.5 : 1;
    this.audio.setVolumes({ master: s.volMaster, sfx: s.volSfx, music: s.volMusic, ui: s.volUi, ambience: s.volAmbience }, s.mono);
  }
  load(def: MapDefinition, time: TimeOfDay): void {
    lens.hide = (gone) => this.fx.smoke(!gone);
    lens.crowd = (f) => this.cast.cull(f);
    this.cast.clear();
    this.props.clear();
    this.night.clear();
    this.supports.clear();
    this.wonders.clear();
    this.bow.clear();
    this.fx.clear();
    this.def = def;
    this.daytime = time;
    this.map.load(def, this.world, time, this.renderer.tier.hiRes);
    this.owls.load(def);
    this.sound();
  }
  setTime(time: TimeOfDay): void {
    this.daytime = time;
    this.map.setTime(time);
    this.sound();
  }
  /** Also needed after the first click, because sound only exists from then on. */
  sound(): void {
    if (!this.def) return;
    this.audio.setRoom(!!this.def.indoor);
    this.audio.ambience(this.def, this.map.weather, this.daytime === 'night');
  }
  draw(dt: number): void {
    this.time += dt;
    this.map.update(this.time, this.camera.position);
    this.fx.update(dt, this.world.col);
    const p = this.camera.position;
    this.audio.listener(p.x, p.y, p.z, this.camera.rotation.y, this.camera.rotation.x);
    this.camera.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera, this.map.preset);
  }
  /** Prepares every shader before the first frame, so the match starts without a hitch. */
  async warm(extra: THREE.Object3D[] = []): Promise<void> {
    this.scene.updateMatrixWorld();
    await this.renderer.warm(this.scene, this.camera, this.map.preset, extra);
  }
}
