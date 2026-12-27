import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { WeaponAttachments, WeaponId } from '../core/EventBus';
import type { WeaponLoadouts } from '../core/Storage';
import {
  BARREL_ATTACHMENTS,
  MAGAZINE_ATTACHMENTS,
  MUZZLE_ATTACHMENTS,
  OPTIC_ATTACHMENTS,
  SLOT_LABELS,
  UNDERBARREL_ATTACHMENTS,
} from '../weapons/AttachmentDefs';
import { Gunsmith } from '../weapons/Gunsmith';
import { buildWeaponMesh } from '../weapons/ViewModel3D';
import { GUNSMITH_PRESETS, WEAPON_DEFS, WEAPON_ORDER, type PresetKey } from '../weapons/WeaponDefs';

export class GunsmithUI {
  public root: HTMLDivElement;
  public selectedWeapon: WeaponId = 'm4a1';

  private loadouts: WeaponLoadouts;
  private onChange: (weaponId: WeaponId, loadouts: WeaponLoadouts) => void;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private turntable = new THREE.Group();
  private animId: number | null = null;
  private isDragging = false;
  private lastDragX = 0;
  private rotY = 0.55;
  private rotX = 0.08;
  private viewportEl!: HTMLDivElement;

  constructor(
    loadouts: WeaponLoadouts,
    onChange: (weaponId: WeaponId, loadouts: WeaponLoadouts) => void
  ) {
    this.loadouts = loadouts;
    this.onChange = onChange;
    this.root = document.createElement('div');
    this.root.className = 'gunsmith-shell';

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf4f2ec);
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.05, 20);
    this.camera.position.set(0, 0.06, 1.34);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xd8d5cd, 1.4);
    const key = new THREE.DirectionalLight(0xfffdf8, 2.2);
    key.position.set(2.2, 3.0, 2.6);
    const rim = new THREE.DirectionalLight(0xff5226, 0.7);
    rim.position.set(-2.5, 1.2, -2.0);
    this.scene.add(hemi, key, rim, this.turntable);

    this.renderDOM();
  }

  setActive(active: boolean): void {
    if (active) {
      this.ensureRenderer();
      this.rebuild3DWeapon();
      this.startLoop();
    } else if (this.animId !== null) {
      cancelAnimationFrame(this.animId);
      this.animId = null;
    }
  }

  private ensureRenderer(): void {
    if (this.renderer || !this.viewportEl) return;
    const canvas = this.viewportEl.querySelector('canvas') as HTMLCanvasElement;
    if (!canvas) return;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.resizeViewport();
  }

  private resizeViewport(): void {
    if (!this.renderer || !this.viewportEl) return;
    const w = Math.max(320, this.viewportEl.clientWidth);
    const h = Math.max(240, this.viewportEl.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private rebuild3DWeapon(): void {
    while (this.turntable.children.length > 0) {
      this.turntable.remove(this.turntable.children[0]);
    }
    const built = buildWeaponMesh(this.selectedWeapon, this.loadouts[this.selectedWeapon], 0, false);
    // Detach the 22m ADS laser ray before measuring physical weapon bounds so Tac-Laser never zooms out framing!
    let laserOrigin: THREE.Vector3 | null = null;
    if (built.laserBeam) {
      laserOrigin = new THREE.Vector3(
        built.laserBeam.position.x,
        built.laserBeam.position.y,
        built.laserBeam.position.z + 11
      );
      built.group.remove(built.laserBeam);
    }
    const bbox = new THREE.Box3().setFromObject(built.group);
    const center = bbox.getCenter(new THREE.Vector3());
    const size = bbox.getSize(new THREE.Vector3());
    const maxSpan = Math.max(0.55, size.z, size.x);
    const fitScale = Math.min(1.26, 0.92 / maxSpan);
    if (laserOrigin) {
      const shortPreviewBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0016, 0.0016, 0.36, 6),
        new THREE.MeshBasicMaterial({ color: 0x22ff66, transparent: true, opacity: 0.65 })
      );
      shortPreviewBeam.rotation.x = Math.PI * 0.5;
      shortPreviewBeam.position.set(laserOrigin.x, laserOrigin.y, laserOrigin.z - 0.18);
      built.group.add(shortPreviewBeam);
    }
    built.group.scale.setScalar(fitScale);
    built.group.position.set(-center.x * fitScale, -center.y * fitScale, -center.z * fitScale);
    this.turntable.add(built.group);
  }

  private startLoop(): void {
    if (this.animId !== null) cancelAnimationFrame(this.animId);
    const tick = () => {
      this.animId = requestAnimationFrame(tick);
      if (!this.isDragging) {
        this.rotY += 0.0055;
      }
      this.turntable.rotation.y = this.rotY;
      this.turntable.rotation.x = this.rotX;
      this.resizeViewport();
      this.renderer?.render(this.scene, this.camera);
    };
    tick();
  }

  private renderDOM(): void {
    const stats = Gunsmith.computeStats(this.selectedWeapon, this.loadouts[this.selectedWeapon]);
    const att = this.loadouts[this.selectedWeapon];

    const prevCanvas = this.viewportEl?.querySelector('canvas') ?? null;

    this.root.innerHTML = `
      <div class="bento-card gunsmith-top">
        <div class="pill-row" data-k="weapons">
          ${WEAPON_ORDER.map(
            (id) =>
              `<button class="pill-btn ${id === this.selectedWeapon ? 'active' : ''}" data-weapon="${id}">${WEAPON_DEFS[id].shortName}</button>`
          ).join('')}
        </div>
        <div class="pill-row" data-k="presets">
          ${(Object.keys(GUNSMITH_PRESETS) as PresetKey[])
            .map(
              (k) =>
                `<button class="pill-btn" data-preset="${k}">${GUNSMITH_PRESETS[k].label}</button>`
            )
            .join('')}
        </div>
      </div>

      <div class="gunsmith-stage">
        <div class="gunsmith-viewport" data-k="viewport">
          <div class="gunsmith-viewport-badge">
            <div style="font-size:20px;font-weight:700">${stats.base.name}</div>
            <div style="font-size:12px;color:var(--muted)">${stats.base.categoryLabel} · Alle Aufsätze freigeschaltet</div>
          </div>
          <div class="gunsmith-viewport-hint">Ziehen zum 360°-Drehen</div>
        </div>

        <div class="bento-card">
          <div class="card-label">
            <span>WAFFEN-WERTE</span>
            <span class="mono" style="color:var(--accent)">${stats.adsTimeMs} ms ADS</span>
          </div>
          ${this.renderStatBar('Schaden', stats.ratingDamage, `${stats.damageBody} / ${stats.damageHead}`)}
          ${this.renderStatBar('Feuerrate', stats.ratingFireRate, `${stats.rpm} RPM`)}
          ${this.renderStatBar('Kontrolle', stats.ratingControl, `${stats.ratingControl}/100`)}
          ${this.renderStatBar('Mobilität', stats.ratingMobility, `${Math.round(stats.moveSpeedMult * 100)}%`, true)}
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);display:flex;justify-content:space-between;font-size:12px">
            <span class="hud-muted">Magazin · Nachladen</span>
            <span class="mono" style="font-weight:700">${stats.magSize} Schuss · ${stats.tacticalReloadTimeSec.toFixed(2)} s</span>
          </div>
        </div>
      </div>

      <div class="attachments-grid">
        ${this.renderSlotCard('optic', OPTIC_ATTACHMENTS, att.optic)}
        ${this.renderSlotCard('muzzle', MUZZLE_ATTACHMENTS, att.muzzle)}
        ${this.renderSlotCard('barrel', BARREL_ATTACHMENTS, att.barrel)}
        ${this.renderSlotCard('underbarrel', UNDERBARREL_ATTACHMENTS, att.underbarrel)}
        ${this.renderSlotCard('magazine', MAGAZINE_ATTACHMENTS, att.magazine)}
      </div>
    `;

    this.viewportEl = this.root.querySelector('[data-k="viewport"]') as HTMLDivElement;
    if (prevCanvas) {
      this.viewportEl.prepend(prevCanvas);
    } else {
      const c = document.createElement('canvas');
      this.viewportEl.prepend(c);
    }

    this.bindEvents();
    if (this.renderer) {
      this.rebuild3DWeapon();
    }
  }

  private renderStatBar(label: string, pct: number, valueText: string, accent = false): string {
    return `
      <div class="stat-row">
        <div class="stat-head">
          <span>${label}</span>
          <span class="mono">${valueText}</span>
        </div>
        <div class="stat-track">
          <div class="stat-fill ${accent ? 'accent' : ''}" style="width:${Math.max(8, Math.min(100, pct))}%"></div>
        </div>
      </div>
    `;
  }

  private renderSlotCard<K extends keyof WeaponAttachments>(
    slot: K,
    dict: Record<string, { id: string; name: string; summary: string }>,
    currentVal: string
  ): string {
    return `
      <div class="att-slot-card">
        <div class="card-label" style="margin-bottom:4px">${SLOT_LABELS[slot]}</div>
        ${Object.values(dict)
          .map(
            (opt) => `
          <button class="att-option ${opt.id === currentVal ? 'active' : ''}" data-slot="${slot}" data-val="${opt.id}">
            <div class="att-opt-name">${opt.name}</div>
            <div class="att-opt-desc">${opt.summary}</div>
          </button>`
          )
          .join('')}
      </div>
    `;
  }

  private bindEvents(): void {
    this.root.querySelectorAll('[data-weapon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedWeapon = (btn as HTMLElement).dataset.weapon as WeaponId;
        this.onChange(this.selectedWeapon, this.loadouts);
        this.renderDOM();
        this.ensureRenderer();
        this.rebuild3DWeapon();
      });
    });

    this.root.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = (btn as HTMLElement).dataset.preset as PresetKey;
        this.loadouts[this.selectedWeapon] = GUNSMITH_PRESETS[key].build(this.selectedWeapon);
        this.onChange(this.selectedWeapon, this.loadouts);
        this.renderDOM();
        this.ensureRenderer();
        this.rebuild3DWeapon();
      });
    });

    this.root.querySelectorAll('[data-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = (btn as HTMLElement).dataset.slot as keyof WeaponAttachments;
        const val = (btn as HTMLElement).dataset.val!;
        (this.loadouts[this.selectedWeapon] as unknown as Record<string, string>)[slot] = val;
        this.onChange(this.selectedWeapon, this.loadouts);
        this.renderDOM();
        this.ensureRenderer();
        this.rebuild3DWeapon();
      });
    });

    this.viewportEl.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.lastDragX = e.clientX;
    });
    window.addEventListener('pointerup', () => {
      this.isDragging = false;
    });
    this.viewportEl.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastDragX;
      this.lastDragX = e.clientX;
      this.rotY += dx * 0.012;
    });
  }
}
