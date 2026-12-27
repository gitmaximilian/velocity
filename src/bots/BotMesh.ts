import * as THREE from 'three';

export type BotRole = 'breacher' | 'rifleman' | 'sniper';

export interface BotVisualRig {
  root: THREE.Group;
  glintMesh: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  flashHit: (intensity: number) => void;
}

export function createBotMesh(role: BotRole, friendly = false): BotVisualRig {
  const root = new THREE.Group();

  const accentHex = friendly ? 0x0ea5e9 : 0xff5226;
  const suitHex = role === 'breacher' ? 0x222730 : role === 'sniper' ? 0x2d333b : 0x1d2128;

  const matSuit = new THREE.MeshStandardMaterial({
    color: suitHex,
    roughness: 0.58,
    metalness: 0.3,
    emissive: 0x000000,
  });
  const matVest = new THREE.MeshStandardMaterial({
    color: 0x14171c,
    roughness: 0.42,
    metalness: 0.52,
  });
  const matTan = new THREE.MeshStandardMaterial({
    color: 0xc2aa82,
    roughness: 0.55,
    metalness: 0.2,
  });
  const matAccent = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.72,
    roughness: 0.25,
  });

  // Articulated legs + knee pads
  const legGeo = new THREE.BoxGeometry(0.17, 0.78, 0.19);
  const leftLeg = new THREE.Mesh(legGeo, matSuit);
  leftLeg.position.set(-0.14, 0.39, 0);
  leftLeg.castShadow = true;
  const kneeL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.22), matVest);
  kneeL.position.set(0, 0.04, -0.02);
  leftLeg.add(kneeL);

  const rightLeg = new THREE.Mesh(legGeo, matSuit);
  rightLeg.position.set(0.14, 0.39, 0);
  rightLeg.castShadow = true;
  const kneeR = kneeL.clone();
  rightLeg.add(kneeR);

  // Torso, tactical plate carrier & chest mag pouches
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.68, 0.27), matSuit);
  torso.position.set(0, 1.12, 0);
  torso.castShadow = true;

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.32), matVest);
  vest.position.set(0, 1.16, 0);

  for (let p = -1; p <= 1; p++) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.06), matTan);
    pouch.position.set(p * 0.14, 1.08, -0.17);
    root.add(pouch);
  }

  // Angled shoulder armor & Signal-Glut/Squad strip
  const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.28), matVest);
  shoulderL.position.set(-0.33, 1.35, 0);
  const shoulderR = shoulderL.clone();
  shoulderR.position.x = 0.33;

  const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.29), matAccent);
  trimL.position.set(-0.33, 1.42, 0);
  const trimR = trimL.clone();
  trimR.position.x = 0.33;

  // Tactical Helmet, Headset & Glowing Visor
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), matVest);
  head.position.set(0, 1.62, 0);
  head.castShadow = true;

  const helmetShell = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.16, 0.33), role === 'sniper' ? matTan : matSuit);
  helmetShell.position.set(0, 1.71, 0.01);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.06), matAccent);
  visor.position.set(0, 1.62, -0.145);

  // Detailed held rifle silhouette
  const gunLen = role === 'sniper' ? 0.96 : role === 'breacher' ? 0.52 : 0.72;
  const gunGroup = new THREE.Group();
  const gunBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.1, gunLen),
    new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.3, metalness: 0.85 })
  );
  const gunOptic = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.12), matVest);
  gunOptic.position.set(0, 0.07, 0.05);
  gunGroup.add(gunBody, gunOptic);
  gunGroup.position.set(0.25, 1.18, -0.34);

  // CoD Sniper Scope-Glint
  const glintMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.96,
  });
  const glintMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), glintMat);
  glintMesh.position.set(0.25, 1.28, -0.66);
  glintMesh.visible = false;

  root.add(
    leftLeg,
    rightLeg,
    torso,
    vest,
    shoulderL,
    shoulderR,
    trimL,
    trimR,
    head,
    helmetShell,
    visor,
    gunGroup,
    glintMesh
  );

  return {
    root,
    glintMesh,
    leftLeg,
    rightLeg,
    flashHit: (intensity: number) => {
      matSuit.emissive.setHex(intensity > 0.05 ? 0xff5226 : 0x000000);
      matSuit.emissiveIntensity = intensity * 0.75;
    },
  };
}
