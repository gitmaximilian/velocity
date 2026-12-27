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
  const suitHex = role === 'breacher' ? 0x222730 : role === 'sniper' ? 0x2f353b : 0x1e2228;

  const matSuit = new THREE.MeshStandardMaterial({
    color: suitHex,
    roughness: 0.65,
    metalness: 0.25,
    emissive: 0x000000,
  });
  const matVest = new THREE.MeshStandardMaterial({
    color: 0x13161a,
    roughness: 0.5,
    metalness: 0.45,
  });
  const matAccent = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });

  // Legs
  const legGeo = new THREE.BoxGeometry(0.18, 0.78, 0.2);
  const leftLeg = new THREE.Mesh(legGeo, matSuit);
  leftLeg.position.set(-0.14, 0.39, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, matSuit);
  rightLeg.position.set(0.14, 0.39, 0);
  rightLeg.castShadow = true;

  // Torso & tactical plate carrier
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.68, 0.28), matSuit);
  torso.position.set(0, 1.12, 0);
  torso.castShadow = true;

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.5, 0.32), matVest);
  vest.position.set(0, 1.16, 0);

  // High-contrast Signal-Glut / Squad shoulder strips (10/10 silhouette readability)
  const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.3), matAccent);
  shoulderL.position.set(-0.32, 1.38, 0);
  const shoulderR = shoulderL.clone();
  shoulderR.position.x = 0.32;

  // Helmet & Visor (Head hitbox center at y = 1.62)
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), matVest);
  head.position.set(0, 1.62, 0);
  head.castShadow = true;

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.06), matAccent);
  visor.position.set(0, 1.64, -0.14);

  // Held tactical rifle silhouette
  const gunLen = role === 'sniper' ? 0.92 : role === 'breacher' ? 0.48 : 0.68;
  const gun = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.1, gunLen),
    new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.35, metalness: 0.75 })
  );
  gun.position.set(0.24, 1.18, -0.32);

  // CoD Sniper Scope-Glint (bright white flare visible 0.65 s before firing!)
  const glintMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
  });
  const glintMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glintMat);
  glintMesh.position.set(0.24, 1.28, -0.62);
  glintMesh.visible = false;

  root.add(leftLeg, rightLeg, torso, vest, shoulderL, shoulderR, head, visor, gun, glintMesh);

  let hitFlashTimer = 0;
  return {
    root,
    glintMesh,
    leftLeg,
    rightLeg,
    flashHit: (intensity: number) => {
      hitFlashTimer = Math.max(hitFlashTimer, intensity);
      matSuit.emissive.setHex(intensity > 0.05 ? 0xff5226 : 0x000000);
      matSuit.emissiveIntensity = intensity * 0.7;
    },
  };
}
