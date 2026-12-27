import * as THREE from 'three';
import type { PlayerStance, WeaponAttachments, WeaponId } from '../core/EventBus';
import { WEAPON_DEFS } from './WeaponDefs';

export interface BuiltWeaponModel {
  group: THREE.Group;
  sightAnchor: THREE.Vector3;
  muzzlePoint: THREE.Vector3;
  ejectPoint: THREE.Vector3;
  laserBeam: THREE.Mesh | null;
  magMesh: THREE.Mesh;
}

const MAT_GUNMETAL = new THREE.MeshStandardMaterial({
  color: 0x1e2024,
  roughness: 0.36,
  metalness: 0.74,
});
const MAT_DARK_STEEL = new THREE.MeshStandardMaterial({
  color: 0x121417,
  roughness: 0.3,
  metalness: 0.82,
});
const MAT_FDE_TAN = new THREE.MeshStandardMaterial({
  color: 0xb8a17e,
  roughness: 0.56,
  metalness: 0.16,
});
const MAT_GRIP = new THREE.MeshStandardMaterial({
  color: 0x191b1e,
  roughness: 0.85,
  metalness: 0.1,
});
const MAT_LENS = new THREE.MeshBasicMaterial({
  color: 0x7dd3fc,
  transparent: true,
  opacity: 0.14,
  depthWrite: false,
});
const MAT_RETICLE_RED = new THREE.MeshBasicMaterial({ color: 0xff2e1f });
const MAT_RETICLE_GLUT = new THREE.MeshBasicMaterial({ color: 0xff5226 });
const MAT_LASER_BEAM = new THREE.MeshBasicMaterial({
  color: 0x22ff66,
  transparent: true,
  opacity: 0.45,
  depthWrite: false,
});

const PAP_COLORS = [0x000000, 0xff5226, 0x38bdf8, 0xf59e0b];

export function buildWeaponMesh(
  weaponId: WeaponId,
  attachments: WeaponAttachments,
  papTier = 0
): BuiltWeaponModel {
  const def = WEAPON_DEFS[weaponId];
  const group = new THREE.Group();

  const receiverMat = def.tanAccent ? MAT_FDE_TAN : MAT_GUNMETAL;

  // Proportions per weapon class
  const isSmg = weaponId === 'mp5';
  const isShotgun = weaponId === 'm870';
  const isSniper = weaponId === 'ax50';
  const isDmr = weaponId === 'mk14';
  const isAk = weaponId === 'ak105';

  const recLen = isSniper ? 0.34 : isDmr ? 0.31 : isSmg ? 0.22 : 0.27;
  const recH = isShotgun ? 0.068 : 0.074;
  const recW = 0.044;

  // Main upper/lower receiver
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(recW, recH, recLen), receiverMat);
  receiver.position.set(0, 0, 0);
  group.add(receiver);

  // Upper Picatinny rail
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(recW * 0.65, 0.014, recLen + 0.12),
    MAT_DARK_STEEL
  );
  rail.position.set(0, recH * 0.5 + 0.007, -0.04);
  group.add(rail);

  // Pack-a-Punch glowing inlays (Tier I–III)
  if (papTier > 0) {
    const papMat = new THREE.MeshBasicMaterial({
      color: PAP_COLORS[Math.min(3, papTier)],
    });
    const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, recLen * 0.85), papMat);
    stripL.position.set(-recW * 0.52, 0.012, 0);
    const stripR = stripL.clone();
    stripR.position.x = recW * 0.52;
    group.add(stripL, stripR);
  }

  // Barrel length affected by Barrel attachment
  const baseBarrelLen = isSniper ? 0.44 : isShotgun ? 0.36 : isDmr ? 0.35 : isSmg ? 0.16 : 0.26;
  const barrelScale =
    attachments.barrel === 'cqb' ? 0.72 : attachments.barrel === 'heavy' ? 1.24 : 1.0;
  const barrelLen = baseBarrelLen * barrelScale;
  const barrelStartZ = -recLen * 0.5;
  const barrelEndZ = barrelStartZ - barrelLen;

  // Handguard shroud
  const handguardLen = barrelLen * 0.68;
  const handguard = new THREE.Mesh(
    new THREE.BoxGeometry(recW * 0.92, recH * 0.72, handguardLen),
    MAT_GUNMETAL
  );
  handguard.position.set(0, 0.006, barrelStartZ - handguardLen * 0.5);
  group.add(handguard);

  // Barrel tube
  const barrelRadius = isSniper ? 0.013 : isShotgun ? 0.014 : 0.0095;
  const barrelMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(barrelRadius, barrelRadius, barrelLen, 12),
    MAT_DARK_STEEL
  );
  barrelMesh.rotation.x = Math.PI * 0.5;
  barrelMesh.position.set(0, 0.012, barrelStartZ - barrelLen * 0.5);
  group.add(barrelMesh);

  // Shotgun under-barrel magazine tube
  if (isShotgun) {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, barrelLen * 0.88, 10),
      MAT_GUNMETAL
    );
    tube.rotation.x = Math.PI * 0.5;
    tube.position.set(0, -0.018, barrelStartZ - barrelLen * 0.44);
    group.add(tube);
  }

  // Muzzle Attachment
  let muzzleTipZ = barrelEndZ;
  if (attachments.muzzle === 'suppressor') {
    const supLen = 0.16;
    const sup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0185, 0.0185, supLen, 14),
      MAT_DARK_STEEL
    );
    sup.rotation.x = Math.PI * 0.5;
    sup.position.set(0, 0.012, barrelEndZ - supLen * 0.5);
    group.add(sup);
    muzzleTipZ -= supLen;
  } else if (attachments.muzzle === 'compensator') {
    const comp = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.024, 0.055), MAT_DARK_STEEL);
    comp.position.set(0, 0.012, barrelEndZ - 0.025);
    group.add(comp);
    muzzleTipZ -= 0.055;
  } else if (attachments.muzzle === 'brake') {
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.02, 0.048), MAT_GUNMETAL);
    brake.position.set(0, 0.012, barrelEndZ - 0.024);
    group.add(brake);
    muzzleTipZ -= 0.048;
  }

  // Stock & Pistol Grip
  const stockLen = attachments.barrel === 'cqb' ? 0.13 : 0.21;
  const stock = new THREE.Mesh(
    new THREE.BoxGeometry(0.034, 0.068, stockLen),
    def.tanAccent ? MAT_FDE_TAN : MAT_GUNMETAL
  );
  stock.position.set(0, -0.008, recLen * 0.5 + stockLen * 0.5);
  group.add(stock);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.038), MAT_GRIP);
  grip.position.set(0, -0.072, recLen * 0.34);
  grip.rotation.x = 0.28;
  group.add(grip);

  // Magazine (scales with Ext Mag / Fast Mag pull loop)
  const magH = isShotgun ? 0.03 : isSniper ? 0.075 : attachments.magazine === 'ext_mag' ? 0.19 : 0.13;
  const magW = isSmg ? 0.022 : 0.028;
  const magD = isSniper || isDmr ? 0.065 : isSmg ? 0.032 : 0.048;
  const magMesh = new THREE.Mesh(
    new THREE.BoxGeometry(magW, magH, magD),
    attachments.magazine === 'high_velocity' ? MAT_FDE_TAN : MAT_DARK_STEEL
  );
  magMesh.position.set(0, -recH * 0.5 - magH * 0.45, -0.02);
  magMesh.rotation.x = isAk ? -0.2 : -0.08;
  if (attachments.magazine === 'fast_mag') {
    const pull = new THREE.Mesh(new THREE.BoxGeometry(magW * 1.15, 0.018, magD * 0.8), MAT_RETICLE_GLUT);
    pull.position.set(0, -magH * 0.52, 0);
    magMesh.add(pull);
  }
  group.add(magMesh);

  // Underbarrel Attachment (Foregrip or Green Tac-Laser)
  let laserBeam: THREE.Mesh | null = null;
  if (attachments.underbarrel === 'commando_grip') {
    const angled = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.048, 0.095), MAT_GRIP);
    angled.position.set(0, -0.038, barrelStartZ - handguardLen * 0.55);
    angled.rotation.x = -0.35;
    group.add(angled);
  } else if (attachments.underbarrel === 'merc_grip') {
    const vert = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.095, 10), MAT_GRIP);
    vert.position.set(0, -0.068, barrelStartZ - handguardLen * 0.55);
    group.add(vert);
  } else if (attachments.underbarrel === 'tac_laser') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.022, 0.068), MAT_FDE_TAN);
    box.position.set(recW * 0.68, 0.012, barrelStartZ - handguardLen * 0.65);
    group.add(box);

    const beamLen = 18;
    laserBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0014, beamLen, 6), MAT_LASER_BEAM);
    laserBeam.rotation.x = Math.PI * 0.5;
    laserBeam.position.set(recW * 0.68, 0.012, barrelStartZ - handguardLen * 0.65 - beamLen * 0.5 - 0.035);
    laserBeam.visible = false;
    group.add(laserBeam);
  }

  // Optic Attachment + Exact sightAnchor for 100% centered 3D ADS
  const railTopY = recH * 0.5 + 0.014;
  const sightAnchor = new THREE.Vector3(0, railTopY + 0.024, 0.02);

  if (attachments.optic === 'iron') {
    const rearL = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.024, 0.014), MAT_DARK_STEEL);
    rearL.position.set(-0.012, railTopY + 0.012, 0.08);
    const rearR = rearL.clone();
    rearR.position.x = 0.012;
    const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.026, 0.006), MAT_DARK_STEEL);
    frontPost.position.set(0, railTopY + 0.013, barrelStartZ - handguardLen * 0.85);
    const frontTip = new THREE.Mesh(new THREE.BoxGeometry(0.0045, 0.0045, 0.007), MAT_RETICLE_GLUT);
    frontTip.position.set(0, railTopY + 0.024, barrelStartZ - handguardLen * 0.85);
    group.add(rearL, rearR, frontPost, frontTip);
    sightAnchor.set(0, railTopY + 0.024, 0.08);
  } else if (attachments.optic === 'reflex') {
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.01, 0.052), MAT_DARK_STEEL);
    basePlate.position.set(0, railTopY + 0.005, 0.01);
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.034, 0.012), MAT_GUNMETAL);
    frameL.position.set(-0.017, railTopY + 0.025, 0.005);
    const frameR = frameL.clone();
    frameR.position.x = 0.017;
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.004, 0.012), MAT_GUNMETAL);
    frameTop.position.set(0, railTopY + 0.042, 0.005);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.03), MAT_LENS);
    lens.position.set(0, railTopY + 0.025, 0.005);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0014, 8, 8), MAT_RETICLE_RED);
    dot.position.set(0, railTopY + 0.025, 0.004);
    group.add(basePlate, frameL, frameR, frameTop, lens, dot);
    sightAnchor.set(0, railTopY + 0.025, 0.01);
  } else if (attachments.optic === 'holo') {
    const hoodW = 0.042;
    const hoodH = 0.038;
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.012, 0.068), MAT_DARK_STEEL);
    basePlate.position.set(0, railTopY + 0.006, 0.01);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.005, hoodH, 0.048), MAT_GUNMETAL);
    sideL.position.set(-hoodW * 0.5, railTopY + 0.028, 0.01);
    const sideR = sideL.clone();
    sideR.position.x = hoodW * 0.5;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(hoodW + 0.005, 0.005, 0.048), MAT_GUNMETAL);
    topBar.position.set(0, railTopY + 0.047, 0.01);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.032), MAT_LENS);
    lens.position.set(0, railTopY + 0.028, 0.01);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.0055, 0.0068, 24), MAT_RETICLE_GLUT);
    ring.position.set(0, railTopY + 0.028, 0.009);
    const centerDot = new THREE.Mesh(new THREE.SphereGeometry(0.0011, 8, 8), MAT_RETICLE_GLUT);
    centerDot.position.set(0, railTopY + 0.028, 0.009);
    group.add(basePlate, sideL, sideR, topBar, lens, ring, centerDot);
    sightAnchor.set(0, railTopY + 0.028, 0.015);
  } else if (attachments.optic === 'acog') {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.016, 0.08), MAT_DARK_STEEL);
    mount.position.set(0, railTopY + 0.008, 0.0);
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.018, 0.13, 14, 1, true),
      MAT_GUNMETAL
    );
    tube.rotation.x = Math.PI * 0.5;
    tube.position.set(0, railTopY + 0.032, -0.01);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.0009, 0.001), MAT_RETICLE_GLUT);
    crossH.position.set(0, railTopY + 0.032, -0.02);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.0009, 0.024, 0.001), MAT_RETICLE_GLUT);
    crossV.position.set(0, railTopY + 0.032, -0.02);
    group.add(mount, tube, crossH, crossV);
    sightAnchor.set(0, railTopY + 0.032, 0.045);
  } else if (attachments.optic === 'sniper_scope') {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.02, 0.11), MAT_DARK_STEEL);
    mount.position.set(0, railTopY + 0.01, -0.01);
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.02, 0.24, 16, 1, true),
      MAT_DARK_STEEL
    );
    tube.rotation.x = Math.PI * 0.5;
    tube.position.set(0, railTopY + 0.036, -0.02);
    const bell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.025, 0.05, 16, 1, true),
      MAT_GUNMETAL
    );
    bell.rotation.x = Math.PI * 0.5;
    bell.position.set(0, railTopY + 0.036, -0.15);
    group.add(mount, tube, bell);
    sightAnchor.set(0, railTopY + 0.036, 0.09);
  }

  return {
    group,
    sightAnchor,
    muzzlePoint: new THREE.Vector3(0, 0.012, muzzleTipZ),
    ejectPoint: new THREE.Vector3(recW * 0.6, 0.012, 0.01),
    laserBeam,
    magMesh,
  };
}

export class ViewModel3D {
  public root = new THREE.Group();
  private currentModel: BuiltWeaponModel | null = null;
  private hipOffset = new THREE.Vector3(0.21, -0.2, -0.39);
  private bobPhase = 0;
  private kickZ = 0;
  private kickPitch = 0;
  private swayX = 0;
  private swayY = 0;
  private worldMuzzleScratch = new THREE.Vector3();
  private worldEjectScratch = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera) {
    camera.add(this.root);
  }

  setWeapon(weaponId: WeaponId, attachments: WeaponAttachments, papTier = 0): void {
    if (this.currentModel) {
      this.root.remove(this.currentModel.group);
    }
    this.currentModel = buildWeaponMesh(weaponId, attachments, papTier);
    this.root.add(this.currentModel.group);
  }

  triggerFireKick(strength: number): void {
    this.kickZ = Math.min(0.075, this.kickZ + 0.028 * strength);
    this.kickPitch = Math.min(0.18, this.kickPitch + 0.065 * strength);
  }

  addMouseSway(dx: number, dy: number): void {
    this.swayX = THREE.MathUtils.clamp(this.swayX - dx * 0.00018, -0.028, 0.028);
    this.swayY = THREE.MathUtils.clamp(this.swayY + dy * 0.00018, -0.022, 0.022);
  }

  update(
    dt: number,
    adsAlpha: number,
    stance: PlayerStance,
    speedKmh: number,
    reloadProgress: number,
    isReloading: boolean,
    isSniperScopeOverlay: boolean
  ): void {
    if (!this.currentModel) return;
    this.root.visible = !isSniperScopeOverlay;

    const decay = Math.exp(-18 * dt);
    this.kickZ *= decay;
    this.kickPitch *= decay;
    this.swayX = THREE.MathUtils.lerp(this.swayX, 0, Math.min(1, dt * 11));
    this.swayY = THREE.MathUtils.lerp(this.swayY, 0, Math.min(1, dt * 11));

    const moving = speedKmh > 4;
    if (moving) {
      this.bobPhase += dt * (stance === 'tac_sprint' ? 12.5 : stance === 'sprint' ? 10 : 7.5);
    }

    const damp = 1 - adsAlpha * 0.94;
    const bobX = moving ? Math.cos(this.bobPhase) * 0.008 * damp : 0;
    const bobY = moving ? Math.abs(Math.sin(this.bobPhase)) * 0.008 * damp : 0;

    // Exact mathematical ADS target: sightAnchor lands precisely at (0, 0, -0.24) in camera space
    const anchor = this.currentModel.sightAnchor;
    const adsX = -anchor.x;
    const adsY = -anchor.y;
    const adsZ = -0.24 - anchor.z;

    let hipX = this.hipOffset.x;
    let hipY = this.hipOffset.y;
    let hipZ = this.hipOffset.z;
    let hipRotX = 0;
    let hipRotY = 0;
    let hipRotZ = 0;

    if (stance === 'tac_sprint' && adsAlpha < 0.15) {
      // Classic CoD Tactical Sprint raised-weapon pose
      hipX = 0.12;
      hipY = -0.15;
      hipZ = -0.35;
      hipRotX = 0.42;
      hipRotY = 0.48;
      hipRotZ = -0.18;
    } else if (stance === 'slide' && adsAlpha < 0.5) {
      hipRotZ = 0.24;
      hipY = -0.23;
    } else if (stance === 'dive') {
      hipRotZ = 0.15;
      hipY = -0.18;
    }

    if (isReloading) {
      const dip = Math.sin(reloadProgress * Math.PI);
      hipY -= dip * 0.14;
      hipRotX -= dip * 0.48;
      hipRotZ += dip * 0.35;
      this.currentModel.magMesh.position.y = -0.1 - dip * 0.11;
    } else {
      this.currentModel.magMesh.position.y = -0.1;
    }

    const px = THREE.MathUtils.lerp(hipX, adsX, adsAlpha) + bobX + this.swayX * damp;
    const py = THREE.MathUtils.lerp(hipY, adsY, adsAlpha) - bobY + this.swayY * damp;
    const pz = THREE.MathUtils.lerp(hipZ, adsZ, adsAlpha) + this.kickZ;

    this.currentModel.group.position.set(px, py, pz);
    this.currentModel.group.rotation.set(
      THREE.MathUtils.lerp(hipRotX, 0, adsAlpha) + this.kickPitch,
      THREE.MathUtils.lerp(hipRotY, 0, adsAlpha),
      THREE.MathUtils.lerp(hipRotZ, 0, adsAlpha)
    );

    if (this.currentModel.laserBeam) {
      this.currentModel.laserBeam.visible = adsAlpha > 0.25 && !isReloading;
    }
  }

  getWorldMuzzlePosition(): THREE.Vector3 {
    if (!this.currentModel) return this.worldMuzzleScratch.set(0, 0, 0);
    this.worldMuzzleScratch.copy(this.currentModel.muzzlePoint);
    return this.currentModel.group.localToWorld(this.worldMuzzleScratch);
  }

  getWorldEjectPosition(): THREE.Vector3 {
    if (!this.currentModel) return this.worldEjectScratch.set(0, 0, 0);
    this.worldEjectScratch.copy(this.currentModel.ejectPoint);
    return this.currentModel.group.localToWorld(this.worldEjectScratch);
  }
}
