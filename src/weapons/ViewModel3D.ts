import * as THREE from 'three';
import type { PlayerStance, WeaponAttachments, WeaponId } from '../core/EventBus';
import { WEAPON_DEFS } from './WeaponDefs';

export interface BuiltWeaponModel {
  group: THREE.Group;
  sightAnchor: THREE.Vector3;
  muzzlePoint: THREE.Vector3;
  ejectPoint: THREE.Vector3;
  laserBeam: THREE.Mesh | null;
  magMesh: THREE.Group;
  boltMesh: THREE.Mesh | null;
  pumpMesh: THREE.Group | null;
  leftHandGroup: THREE.Group | null;
  magRestY: number;
  boltRestZ: number;
  pumpRestZ: number;
  leftHandRestPos: THREE.Vector3;
}

// High-craft PBR materials for THE FINALS × Modern Warfare contrast
const MAT_GUNMETAL = new THREE.MeshStandardMaterial({
  color: 0x20242b,
  roughness: 0.34,
  metalness: 0.82,
});
const MAT_DARK_STEEL = new THREE.MeshStandardMaterial({
  color: 0x121418,
  roughness: 0.28,
  metalness: 0.88,
});
const MAT_CHROME = new THREE.MeshStandardMaterial({
  color: 0xc8cdd4,
  roughness: 0.18,
  metalness: 0.94,
});
const MAT_POLYMER = new THREE.MeshStandardMaterial({
  color: 0x181a1e,
  roughness: 0.78,
  metalness: 0.08,
});
const MAT_FDE_TAN = new THREE.MeshStandardMaterial({
  color: 0xc2aa82,
  roughness: 0.48,
  metalness: 0.22,
});
const MAT_GLOVE_DARK = new THREE.MeshStandardMaterial({
  color: 0x1a1d22,
  roughness: 0.72,
  metalness: 0.12,
});
const MAT_SLEEVE = new THREE.MeshStandardMaterial({
  color: 0x252b34,
  roughness: 0.82,
  metalness: 0.06,
});
const MAT_BRASS = new THREE.MeshStandardMaterial({
  color: 0xd4af37,
  roughness: 0.25,
  metalness: 0.9,
});
const MAT_SHELL_RED = new THREE.MeshStandardMaterial({
  color: 0xc8281e,
  roughness: 0.45,
  metalness: 0.12,
});
const MAT_ACCENT_GLUT = new THREE.MeshStandardMaterial({
  color: 0xff5226,
  roughness: 0.32,
  metalness: 0.55,
  emissive: 0xff5226,
  emissiveIntensity: 0.22,
});
const MAT_LENS = new THREE.MeshPhysicalMaterial({
  color: 0x7dd3fc,
  roughness: 0.06,
  metalness: 0.1,
  transmission: 0.45,
  transparent: true,
  opacity: 0.24,
  depthWrite: false,
});
const MAT_RETICLE_RED = new THREE.MeshBasicMaterial({ color: 0xff281c });
const MAT_RETICLE_GLUT = new THREE.MeshBasicMaterial({ color: 0xff5226 });
const MAT_RETICLE_DARK = new THREE.MeshBasicMaterial({ color: 0x101216 });
const MAT_LASER_BEAM = new THREE.MeshBasicMaterial({
  color: 0x22ff66,
  transparent: true,
  opacity: 0.48,
  depthWrite: false,
});

const PAP_COLORS = [0x000000, 0xff5226, 0x38bdf8, 0xf59e0b];

function addPicatinnyTeeth(parent: THREE.Group, y: number, zStart: number, zEnd: number, width: number): void {
  const step = 0.014;
  const toothGeo = new THREE.BoxGeometry(width, 0.005, 0.007);
  for (let z = zStart; z >= zEnd; z -= step) {
    const t = new THREE.Mesh(toothGeo, MAT_DARK_STEEL);
    t.position.set(0, y, z);
    parent.add(t);
  }
}

function createGlovedHand(isLeft: boolean): THREE.Group {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.044, 0.068), MAT_GLOVE_DARK);
  const knucklePlate = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.012, 0.042), MAT_FDE_TAN);
  knucklePlate.position.set(0, 0.023, -0.008);

  // Wrapped tactical fingers
  for (let f = 0; f < 4; f++) {
    const finger = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.036, 0.013), MAT_GLOVE_DARK);
    finger.position.set((isLeft ? 1 : -1) * 0.024, -0.008, -0.022 + f * 0.015);
    g.add(finger);
  }
  const wristStrap = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.048, 0.016), MAT_ACCENT_GLUT);
  wristStrap.position.set(0, 0, 0.04);

  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.042, 0.28, 10), MAT_SLEEVE);
  forearm.rotation.x = Math.PI * 0.44;
  forearm.rotation.z = isLeft ? 0.32 : -0.22;
  forearm.position.set(isLeft ? -0.048 : 0.038, -0.038, 0.17);

  g.add(palm, knucklePlate, wristStrap, forearm);
  return g;
}

export function buildWeaponMesh(
  weaponId: WeaponId,
  attachments: WeaponAttachments,
  papTier = 0,
  includeHands = true
): BuiltWeaponModel {
  const def = WEAPON_DEFS[weaponId];
  const group = new THREE.Group();

  const isSmg = weaponId === 'mp5';
  const isShotgun = weaponId === 'm870';
  const isSniper = weaponId === 'ax50';
  const isDmr = weaponId === 'mk14';
  const isAk = weaponId === 'ak105';

  const primaryMat = def.tanAccent ? MAT_FDE_TAN : MAT_GUNMETAL;
  const recLen = isSniper ? 0.36 : isDmr ? 0.32 : isSmg ? 0.23 : 0.28;
  const recH = isShotgun ? 0.068 : 0.074;
  const recW = isSniper ? 0.05 : 0.045;

  // 1. Split Upper & Lower Receiver
  const lowerRec = new THREE.Mesh(new THREE.BoxGeometry(recW * 0.94, recH * 0.5, recLen), MAT_GUNMETAL);
  lowerRec.position.set(0, -recH * 0.22, 0);
  const upperRec = new THREE.Mesh(new THREE.BoxGeometry(recW, recH * 0.56, recLen + 0.015), primaryMat);
  upperRec.position.set(0, recH * 0.24, -0.005);
  group.add(lowerRec, upperRec);

  // Handguard & Barrel Dimensions (computed upfront so top rail spans seamlessly!)
  const baseBarrelLen = isSniper ? 0.44 : isShotgun ? 0.37 : isDmr ? 0.35 : isSmg ? 0.17 : 0.27;
  const barrelScale =
    attachments.barrel === 'cqb' ? 0.72 : attachments.barrel === 'heavy' ? 1.2 : 1.0;
  const barrelLen = baseBarrelLen * barrelScale;
  const barrelStartZ = -recLen * 0.5;
  const barrelEndZ = barrelStartZ - barrelLen;
  const handguardLen = Math.min(barrelLen * 0.74, 0.28);

  // Continuous Top Spine + Ventilated Barrel Rib (ensures front iron sight NEVER floats!)
  const fullRailEndZ = barrelStartZ - handguardLen;
  const fullRailLen = recLen * 0.5 + Math.abs(fullRailEndZ);
  const railSpine = new THREE.Mesh(
    new THREE.BoxGeometry(recW * 0.62, 0.011, fullRailLen),
    MAT_DARK_STEEL
  );
  railSpine.position.set(0, recH * 0.52 + 0.005, (recLen * 0.5 + fullRailEndZ) * 0.5);
  group.add(railSpine);
  const railTopY = recH * 0.52 + 0.013;
  addPicatinnyTeeth(group, railTopY, recLen * 0.44, fullRailEndZ + 0.01, recW * 0.58);

  // Ejection Port + Reciprocating Chrome Bolt Carrier
  const ejectPort = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.022, 0.065), MAT_DARK_STEEL);
  ejectPort.position.set(recW * 0.48, recH * 0.24, -0.02);
  const boltRestZ = -0.02;
  const boltMesh = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.019, 0.058), MAT_CHROME);
  boltMesh.position.set(recW * 0.47, recH * 0.24, boltRestZ);
  group.add(ejectPort, boltMesh);

  // Brass Deflector + Anodized Fire Selector + Charging Handle
  const deflector = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.024, 0.022), MAT_GUNMETAL);
  deflector.position.set(recW * 0.54, recH * 0.22, 0.032);
  deflector.rotation.y = 0.35;
  const selector = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.024), MAT_ACCENT_GLUT);
  selector.position.set(-recW * 0.52, -0.008, 0.055);
  selector.rotation.x = -0.4;
  const chargingHandle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 0.016), MAT_ACCENT_GLUT);
  chargingHandle.position.set(0, recH * 0.34, recLen * 0.52);
  group.add(deflector, selector, chargingHandle);

  // Trigger Guard & Trigger
  const tGuard = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.006, 0.055), MAT_GUNMETAL);
  tGuard.position.set(0, -recH * 0.55 - 0.02, 0.048);
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.022, 0.009), MAT_ACCENT_GLUT);
  trigger.position.set(0, -recH * 0.52 - 0.005, 0.052);
  trigger.rotation.x = 0.35;
  group.add(tGuard, trigger);

  // Pack-a-Punch Emissive Circuit Strips (Tier I-III)
  if (papTier > 0) {
    const papMat = new THREE.MeshBasicMaterial({ color: PAP_COLORS[Math.min(3, papTier)] });
    const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.009, recLen * 0.9), papMat);
    stripL.position.set(-recW * 0.52, recH * 0.14, 0);
    const stripR = stripL.clone();
    stripR.position.x = recW * 0.52;
    group.add(stripL, stripR);
  }

  // 2. Handguard & Barrel Assembly
  const handguard = new THREE.Mesh(
    new THREE.BoxGeometry(recW * 0.9, recH * 0.72, handguardLen),
    isAk ? MAT_FDE_TAN : MAT_GUNMETAL
  );
  handguard.position.set(0, 0.012, barrelStartZ - handguardLen * 0.5);
  group.add(handguard);

  // M-LOK cooling slots
  const slotCount = Math.max(2, Math.floor(handguardLen / 0.042));
  for (let i = 0; i < slotCount; i++) {
    const sz = barrelStartZ - 0.032 - i * 0.04;
    const slotL = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.011, 0.022), MAT_DARK_STEEL);
    slotL.position.set(-recW * 0.46, 0.012, sz);
    const slotR = slotL.clone();
    slotR.position.x = recW * 0.46;
    group.add(slotL, slotR);
  }

  const barrelRadius = isSniper ? 0.014 : isShotgun ? 0.0145 : 0.0098;
  const barrelMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(barrelRadius, barrelRadius * 1.12, barrelLen, 14),
    MAT_DARK_STEEL
  );
  barrelMesh.rotation.x = Math.PI * 0.5;
  barrelMesh.position.set(0, 0.014, barrelStartZ - barrelLen * 0.5);
  group.add(barrelMesh);

  if (!isSmg && !isShotgun) {
    const gasBlock = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.032, 0.028), MAT_GUNMETAL);
    gasBlock.position.set(0, 0.019, barrelStartZ - handguardLen - 0.018);
    group.add(gasBlock);
  }

  // Shotgun Pump + Side Saddle, MP5 Cocking Tube, AX-50 Bolt Handle
  let pumpMesh: THREE.Group | null = null;
  const pumpRestZ = barrelStartZ - 0.13;
  if (isShotgun) {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0125, 0.0125, barrelLen * 0.88, 12),
      MAT_GUNMETAL
    );
    tube.rotation.x = Math.PI * 0.5;
    tube.position.set(0, -0.017, barrelStartZ - barrelLen * 0.44);
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.045, 0.016), MAT_DARK_STEEL);
    clamp.position.set(0, -0.002, barrelEndZ + 0.06);
    // Ventilated shotgun top rib extending all the way to barrel tip
    const ventRib = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.009, barrelLen),
      MAT_DARK_STEEL
    );
    ventRib.position.set(0, 0.031, barrelStartZ - barrelLen * 0.5);
    group.add(tube, clamp, ventRib);

    pumpMesh = new THREE.Group();
    const pumpBody = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.14, 12), MAT_POLYMER);
    pumpBody.rotation.x = Math.PI * 0.5;
    pumpMesh.add(pumpBody);
    for (let r = -0.045; r <= 0.045; r += 0.018) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.0235, 0.0025, 6, 12), MAT_DARK_STEEL);
      rib.position.z = r;
      pumpMesh.add(rib);
    }
    pumpMesh.position.set(0, -0.018, pumpRestZ);
    group.add(pumpMesh);

    for (let s = 0; s < 4; s++) {
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.036, 8), MAT_SHELL_RED);
      hull.position.set(-recW * 0.58, 0.006, -0.05 + s * 0.022);
      const brass = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0068, 0.011, 8), MAT_BRASS);
      brass.position.set(-recW * 0.58, -0.012, -0.05 + s * 0.022);
      group.add(hull, brass);
    }
  } else if (isSmg) {
    const cockingTube = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, handguardLen + 0.05, 12), MAT_GUNMETAL);
    cockingTube.rotation.x = Math.PI * 0.5;
    cockingTube.position.set(0, 0.032, barrelStartZ - handguardLen * 0.5);
    const mp5Knob = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.028, 8), MAT_ACCENT_GLUT);
    mp5Knob.rotation.z = 0.7;
    mp5Knob.position.set(-0.022, 0.04, barrelStartZ - handguardLen * 0.75);
    group.add(cockingTube, mp5Knob);
  } else if (isSniper) {
    const boltStem = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.045, 8), MAT_CHROME);
    boltStem.rotation.z = Math.PI * 0.4;
    boltStem.position.set(recW * 0.75, 0.005, 0.05);
    const boltKnob = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), MAT_DARK_STEEL);
    boltKnob.position.set(recW * 0.96, -0.005, 0.05);
    group.add(boltStem, boltKnob);
  }

  // 3. Muzzle Attachment
  let muzzleTipZ = barrelEndZ;
  if (attachments.muzzle === 'suppressor') {
    const supLen = 0.165;
    const sup = new THREE.Mesh(new THREE.CylinderGeometry(0.0195, 0.0195, supLen, 16), MAT_DARK_STEEL);
    sup.rotation.x = Math.PI * 0.5;
    sup.position.set(0, 0.014, barrelEndZ - supLen * 0.5);
    group.add(sup);
    for (let k = 0; k < 3; k++) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.0198, 0.002, 6, 16), MAT_GUNMETAL);
      collar.position.set(0, 0.014, barrelEndZ - 0.025 - k * 0.045);
      group.add(collar);
    }
    muzzleTipZ -= supLen;
  } else if (attachments.muzzle === 'compensator') {
    const comp = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.058), MAT_DARK_STEEL);
    comp.position.set(0, 0.014, barrelEndZ - 0.028);
    const port1 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.006, 0.014), MAT_ACCENT_GLUT);
    port1.position.set(0, 0.027, barrelEndZ - 0.022);
    group.add(comp, port1);
    muzzleTipZ -= 0.058;
  } else if (attachments.muzzle === 'brake') {
    const brakeW = isSniper ? 0.052 : 0.038;
    const brake = new THREE.Mesh(new THREE.BoxGeometry(brakeW, 0.024, 0.056), MAT_GUNMETAL);
    brake.position.set(0, 0.014, barrelEndZ - 0.028);
    group.add(brake);
    muzzleTipZ -= 0.056;
  } else if (isSniper) {
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.028, 0.06), MAT_GUNMETAL);
    brake.position.set(0, 0.014, barrelEndZ - 0.03);
    group.add(brake);
    muzzleTipZ -= 0.06;
  }

  // 4. Stock & Ergonomic Pistol Grip
  const stockLen = attachments.barrel === 'cqb' ? 0.14 : 0.21;
  const stockGroup = new THREE.Group();
  const bufferTube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, stockLen, 10), MAT_DARK_STEEL);
  bufferTube.rotation.x = Math.PI * 0.5;
  bufferTube.position.set(0, 0.006, recLen * 0.5 + stockLen * 0.5);
  const stockCheek = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.044, stockLen * 0.72), primaryMat);
  stockCheek.position.set(0, 0.004, recLen * 0.5 + stockLen * 0.62);
  const buttPad = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.088, 0.022), MAT_POLYMER);
  buttPad.position.set(0, -0.016, recLen * 0.5 + stockLen);
  stockGroup.add(bufferTube, stockCheek, buttPad);
  group.add(stockGroup);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.105, 0.039), MAT_POLYMER);
  grip.position.set(0, -0.072, recLen * 0.34);
  grip.rotation.x = 0.28;
  const gripCap = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.01, 0.04), MAT_ACCENT_GLUT);
  gripCap.position.set(0, -0.122, recLen * 0.42);
  gripCap.rotation.x = 0.28;
  group.add(grip, gripCap);

  // 5. Detailed Magazine
  const magMesh = new THREE.Group();
  const magRestY = -recH * 0.5;
  const magH = isShotgun ? 0.026 : isSniper ? 0.078 : attachments.magazine === 'ext_mag' ? 0.195 : 0.135;
  const magW = isSmg ? 0.022 : 0.029;
  const magD = isSniper || isDmr ? 0.068 : isSmg ? 0.032 : 0.05;
  const magMat = attachments.magazine === 'high_velocity' ? MAT_FDE_TAN : MAT_DARK_STEEL;

  if (isAk || isSmg) {
    const seg1 = new THREE.Mesh(new THREE.BoxGeometry(magW, magH * 0.54, magD), magMat);
    seg1.position.set(0, -magH * 0.27, 0);
    const seg2 = new THREE.Mesh(new THREE.BoxGeometry(magW * 0.96, magH * 0.52, magD), magMat);
    seg2.position.set(0, -magH * 0.72, -0.018);
    seg2.rotation.x = -0.22;
    magMesh.add(seg1, seg2);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(magW, magH, magD), magMat);
    body.position.set(0, -magH * 0.5, 0);
    magMesh.add(body);
  }
  const magFloor = new THREE.Mesh(new THREE.BoxGeometry(magW * 1.16, 0.013, magD * 1.08), MAT_ACCENT_GLUT);
  magFloor.position.set(0, -magH - 0.004, isAk || isSmg ? -0.022 : 0);
  magMesh.add(magFloor);
  magMesh.position.set(0, magRestY, -0.025);
  magMesh.rotation.x = isAk ? -0.18 : -0.06;
  group.add(magMesh);

  // 6. Underbarrel Attachment
  let laserBeam: THREE.Mesh | null = null;
  const supportGripZ = barrelStartZ - handguardLen * 0.58;
  let supportGripY = -0.03;

  if (attachments.underbarrel === 'commando_grip') {
    const angled = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.044, 0.1), MAT_POLYMER);
    angled.position.set(0, -0.036, supportGripZ);
    angled.rotation.x = -0.35;
    group.add(angled);
    supportGripY = -0.048;
  } else if (attachments.underbarrel === 'merc_grip') {
    const vert = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.0155, 0.095, 12), MAT_POLYMER);
    vert.position.set(0, -0.068, supportGripZ);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0155, 0.0025, 6, 12), MAT_ACCENT_GLUT);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.set(0, -0.098, supportGripZ);
    group.add(vert, ring);
    supportGripY = -0.072;
  } else if (attachments.underbarrel === 'tac_laser') {
    const peq = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.024, 0.072), MAT_FDE_TAN);
    peq.position.set(recW * 0.68, 0.014, barrelStartZ - handguardLen * 0.65);
    const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.01, 8), MAT_LASER_BEAM);
    emitter.rotation.x = Math.PI * 0.5;
    emitter.position.set(recW * 0.68, 0.014, barrelStartZ - handguardLen * 0.65 - 0.037);
    group.add(peq, emitter);

    const beamLen = 22;
    laserBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0013, beamLen, 6), MAT_LASER_BEAM);
    laserBeam.rotation.x = Math.PI * 0.5;
    laserBeam.position.set(recW * 0.68, 0.014, barrelStartZ - handguardLen * 0.65 - beamLen * 0.5 - 0.04);
    laserBeam.visible = false;
    group.add(laserBeam);
  }

  // 7. First-Person Tactical Gloved Hands & Forearms (THE FINALS FPS Presence!)
  let leftHandGroup: THREE.Group | null = null;
  const leftHandRestPos = new THREE.Vector3(-0.014, isShotgun ? -0.038 : supportGripY, isShotgun ? pumpRestZ : supportGripZ);
  if (includeHands) {
    const rightHand = createGlovedHand(false);
    rightHand.position.set(0.006, -0.082, recLen * 0.36);
    group.add(rightHand);

    leftHandGroup = createGlovedHand(true);
    leftHandGroup.position.copy(leftHandRestPos);
    group.add(leftHandGroup);
  }

  // 8. High-Detail 3D Optics + Exact sightAnchor seated flush on railTopY
  const sightAnchor = new THREE.Vector3(0, railTopY + 0.024, 0.02);
  const frontSightZ = fullRailEndZ + 0.022;

  if (attachments.optic === 'iron') {
    const rearBase = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.012, 0.024), MAT_DARK_STEEL);
    rearBase.position.set(0, railTopY + 0.004, 0.08);
    const rearL = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.02, 0.014), MAT_GUNMETAL);
    rearL.position.set(-0.011, railTopY + 0.018, 0.08);
    const rearR = rearL.clone();
    rearR.position.x = 0.011;
    // Front post base anchored directly into railSpine (zero floating gap!)
    const frontBase = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.01, 0.02), MAT_DARK_STEEL);
    frontBase.position.set(0, railTopY + 0.002, frontSightZ);
    const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.024, 0.006), MAT_DARK_STEEL);
    frontPost.position.set(0, railTopY + 0.012, frontSightZ);
    const frontFiber = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 8, 8), MAT_RETICLE_GLUT);
    frontFiber.position.set(0, railTopY + 0.024, frontSightZ);
    group.add(rearBase, rearL, rearR, frontBase, frontPost, frontFiber);
    sightAnchor.set(0, railTopY + 0.024, 0.08);
  } else if (attachments.optic === 'reflex') {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.011, 0.054), MAT_DARK_STEEL);
    mount.position.set(0, railTopY + 0.004, 0.01);
    const hoodL = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.034, 0.013), MAT_GUNMETAL);
    hoodL.position.set(-0.017, railTopY + 0.025, 0.005);
    const hoodR = hoodL.clone();
    hoodR.position.x = 0.017;
    const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.0045, 0.013), MAT_GUNMETAL);
    hoodTop.position.set(0, railTopY + 0.042, 0.005);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.03), MAT_LENS);
    lens.position.set(0, railTopY + 0.025, 0.005);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0013, 8, 8), MAT_RETICLE_RED);
    dot.position.set(0, railTopY + 0.025, 0.004);
    group.add(mount, hoodL, hoodR, hoodTop, lens, dot);
    sightAnchor.set(0, railTopY + 0.025, 0.01);
  } else if (attachments.optic === 'holo') {
    const hoodW = 0.044;
    const hoodH = 0.038;
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.013, 0.072), MAT_DARK_STEEL);
    basePlate.position.set(0, railTopY + 0.005, 0.01);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.0055, hoodH, 0.052), MAT_GUNMETAL);
    sideL.position.set(-hoodW * 0.5, railTopY + 0.028, 0.01);
    const sideR = sideL.clone();
    sideR.position.x = hoodW * 0.5;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(hoodW + 0.006, 0.0055, 0.052), MAT_GUNMETAL);
    topBar.position.set(0, railTopY + 0.047, 0.01);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.032), MAT_LENS);
    lens.position.set(0, railTopY + 0.028, 0.01);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.0055, 0.0068, 24), MAT_RETICLE_GLUT);
    ring.position.set(0, railTopY + 0.028, 0.009);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.001, 8, 8), MAT_RETICLE_GLUT);
    dot.position.set(0, railTopY + 0.028, 0.009);
    group.add(basePlate, sideL, sideR, topBar, lens, ring, dot);
    sightAnchor.set(0, railTopY + 0.028, 0.015);
  } else if (attachments.optic === 'acog') {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.018, 0.084), MAT_DARK_STEEL);
    mount.position.set(0, railTopY + 0.008, 0.0);
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.018, 0.135, 16, 1, true),
      MAT_GUNMETAL
    );
    tube.rotation.x = Math.PI * 0.5;
    tube.position.set(0, railTopY + 0.034, -0.01);
    const fiber = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.075, 8), MAT_RETICLE_GLUT);
    fiber.rotation.x = Math.PI * 0.5;
    fiber.position.set(0, railTopY + 0.058, -0.01);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.0008, 0.001), MAT_RETICLE_GLUT);
    crossH.position.set(0, railTopY + 0.034, -0.02);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.0008, 0.024, 0.001), MAT_RETICLE_GLUT);
    crossV.position.set(0, railTopY + 0.034, -0.02);
    group.add(mount, tube, fiber, crossH, crossV);
    sightAnchor.set(0, railTopY + 0.034, 0.048);
  } else if (attachments.optic === 'sniper_scope') {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.022, 0.12), MAT_DARK_STEEL);
    mount.position.set(0, railTopY + 0.01, -0.01);
    const ringF = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.005, 8, 16), MAT_GUNMETAL);
    ringF.position.set(0, railTopY + 0.038, -0.055);
    const ringR = ringF.clone();
    ringR.position.z = 0.035;
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.021, 0.22, 18, 1, true),
      MAT_DARK_STEEL
    );
    tube.rotation.x = Math.PI * 0.5;
    tube.position.set(0, railTopY + 0.038, -0.015);
    const ocular = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.022, 0.055, 18, 1, true),
      MAT_GUNMETAL
    );
    ocular.rotation.x = Math.PI * 0.5;
    ocular.position.set(0, railTopY + 0.038, 0.095);
    const sunshade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.031, 0.024, 0.075, 18, 1, true),
      MAT_GUNMETAL
    );
    sunshade.rotation.x = Math.PI * 0.5;
    sunshade.position.set(0, railTopY + 0.038, -0.155);
    const topTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.016, 12), MAT_GUNMETAL);
    topTurret.position.set(0, railTopY + 0.062, -0.01);
    const sideTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.016, 12), MAT_GUNMETAL);
    sideTurret.rotation.z = Math.PI * 0.5;
    sideTurret.position.set(0.025, railTopY + 0.038, -0.01);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.023, 20), MAT_LENS);
    lens.position.set(0, railTopY + 0.038, -0.09);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.0007, 0.001), MAT_RETICLE_DARK);
    crossH.position.set(0, railTopY + 0.038, -0.088);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.0007, 0.038, 0.001), MAT_RETICLE_DARK);
    crossV.position.set(0, railTopY + 0.038, -0.088);
    const centerDot = new THREE.Mesh(new THREE.SphereGeometry(0.001, 8, 8), MAT_RETICLE_RED);
    centerDot.position.set(0, railTopY + 0.038, -0.087);

    group.add(
      mount,
      ringF,
      ringR,
      tube,
      ocular,
      sunshade,
      topTurret,
      sideTurret,
      lens,
      crossH,
      crossV,
      centerDot
    );
    sightAnchor.set(0, railTopY + 0.038, 0.11);
  }

  return {
    group,
    sightAnchor,
    muzzlePoint: new THREE.Vector3(0, 0.014, muzzleTipZ),
    ejectPoint: new THREE.Vector3(recW * 0.62, 0.016, 0.01),
    laserBeam,
    magMesh,
    boltMesh,
    pumpMesh,
    leftHandGroup,
    magRestY,
    boltRestZ,
    pumpRestZ,
    leftHandRestPos,
  };
}

export class ViewModel3D {
  public root = new THREE.Group();
  private currentModel: BuiltWeaponModel | null = null;
  private hipOffset = new THREE.Vector3(0.21, -0.2, -0.39);
  private bobPhase = 0;
  private idlePhase = 0;
  private kickZ = 0;
  private kickPitch = 0;
  private kickRoll = 0;
  private boltKick = 0;
  private pumpCycle = 0;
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
    this.currentModel = buildWeaponMesh(weaponId, attachments, papTier, true);
    this.root.add(this.currentModel.group);
  }

  triggerFireKick(strength: number): void {
    this.kickZ = Math.min(0.08, this.kickZ + 0.028 * strength);
    this.kickPitch = Math.min(0.19, this.kickPitch + 0.065 * strength);
    this.kickRoll = (Math.random() - 0.5) * 0.04 * strength;
    this.boltKick = 1.0;
    this.pumpCycle = 1.0;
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
    this.kickRoll *= decay;
    this.boltKick = Math.max(0, this.boltKick - dt * 11);
    this.pumpCycle = Math.max(0, this.pumpCycle - dt * 2.4);
    this.swayX = THREE.MathUtils.lerp(this.swayX, 0, Math.min(1, dt * 11));
    this.swayY = THREE.MathUtils.lerp(this.swayY, 0, Math.min(1, dt * 11));

    this.idlePhase += dt * 1.9;
    const moving = speedKmh > 4;
    if (moving) {
      this.bobPhase += dt * (stance === 'tac_sprint' ? 12.5 : stance === 'sprint' ? 10 : 7.5);
    }

    const damp = 1 - adsAlpha * 0.94;
    const idleY = Math.sin(this.idlePhase) * 0.0022 * damp;
    const bobX = moving ? Math.cos(this.bobPhase) * 0.0085 * damp : 0;
    const bobY = moving ? Math.abs(Math.sin(this.bobPhase)) * 0.0085 * damp : 0;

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
      hipX = 0.12;
      hipY = -0.14;
      hipZ = -0.34;
      hipRotX = 0.44;
      hipRotY = 0.52;
      hipRotZ = -0.18;
    } else if (stance === 'slide' && adsAlpha < 0.5) {
      hipRotZ = 0.25;
      hipY = -0.23;
    } else if (stance === 'dive') {
      hipRotZ = 0.16;
      hipY = -0.18;
    }

    const pumpOffset = this.currentModel.pumpMesh ? Math.sin(this.pumpCycle * Math.PI) * 0.065 : 0;

    if (isReloading) {
      const dip = Math.sin(reloadProgress * Math.PI);
      hipY -= dip * 0.14;
      hipRotX -= dip * 0.48;
      hipRotZ += dip * 0.36;
      this.currentModel.magMesh.position.y = this.currentModel.magRestY - dip * 0.11;
      // Support hand moves to magazine well during reload!
      if (this.currentModel.leftHandGroup) {
        this.currentModel.leftHandGroup.position.set(
          -0.01,
          this.currentModel.magRestY - 0.05 - dip * 0.11,
          -0.025
        );
      }
    } else {
      this.currentModel.magMesh.position.y = this.currentModel.magRestY;
      if (this.currentModel.leftHandGroup) {
        this.currentModel.leftHandGroup.position.copy(this.currentModel.leftHandRestPos);
        this.currentModel.leftHandGroup.position.z += pumpOffset;
      }
    }

    if (this.currentModel.boltMesh) {
      this.currentModel.boltMesh.position.z = this.currentModel.boltRestZ + this.boltKick * 0.045;
    }
    if (this.currentModel.pumpMesh) {
      this.currentModel.pumpMesh.position.z = this.currentModel.pumpRestZ + pumpOffset;
    }

    const px = THREE.MathUtils.lerp(hipX, adsX, adsAlpha) + bobX + this.swayX * damp;
    const py = THREE.MathUtils.lerp(hipY, adsY, adsAlpha) - bobY + idleY + this.swayY * damp;
    const pz = THREE.MathUtils.lerp(hipZ, adsZ, adsAlpha) + this.kickZ;

    this.currentModel.group.position.set(px, py, pz);
    this.currentModel.group.rotation.set(
      THREE.MathUtils.lerp(hipRotX, 0, adsAlpha) + this.kickPitch,
      THREE.MathUtils.lerp(hipRotY, 0, adsAlpha),
      THREE.MathUtils.lerp(hipRotZ, 0, adsAlpha) + this.kickRoll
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
