import * as THREE from 'three';

export type ZombieClass = 'walker' | 'sprinter' | 'armored' | 'exploder';

export interface ZombieVisualRig {
  root: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  armorGroup: THREE.Group | null;
  coreMesh: THREE.Mesh | null;
  setHitFlash: (amount: number) => void;
}

export function createZombieMesh(kind: ZombieClass): ZombieVisualRig {
  const root = new THREE.Group();

  const scale = kind === 'armored' ? 1.18 : kind === 'sprinter' ? 0.96 : 1.0;
  root.scale.setScalar(scale);

  const skinColor =
    kind === 'exploder' ? 0x3b2c26 : kind === 'sprinter' ? 0x3f4c46 : 0x4b574f;
  const clothColor = kind === 'armored' ? 0x1d232c : 0x262d36;
  const eyeColor = kind === 'exploder' ? 0xff4500 : kind === 'sprinter' ? 0xff2200 : 0xff8800;

  const matSkin = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.78,
    emissive: 0x000000,
  });
  const matCloth = new THREE.MeshStandardMaterial({
    color: clothColor,
    roughness: 0.72,
  });
  const matEye = new THREE.MeshBasicMaterial({ color: eyeColor });

  const legGeo = new THREE.BoxGeometry(0.17, 0.76, 0.19);
  const leftLeg = new THREE.Mesh(legGeo, matCloth);
  leftLeg.position.set(-0.13, 0.38, 0);
  const rightLeg = new THREE.Mesh(legGeo, matCloth);
  rightLeg.position.set(0.13, 0.38, 0);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.66, 0.27), matCloth);
  torso.position.set(0, 1.1, 0);
  torso.castShadow = true;

  // Outstretched zombie arms
  const armGeo = new THREE.BoxGeometry(0.13, 0.13, 0.56);
  const leftArm = new THREE.Mesh(armGeo, matSkin);
  leftArm.position.set(-0.31, 1.24, -0.26);
  const rightArm = new THREE.Mesh(armGeo, matSkin);
  rightArm.position.set(0.31, 1.24, -0.26);

  // Head + bright glowing amber/red eyes visible in Floodlight Night-Blue
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), matSkin);
  head.position.set(0, 1.6, -0.04);

  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.032, 0.04), matEye);
  eyeL.position.set(-0.065, 1.63, -0.175);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.065;

  root.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, eyeL, eyeR);

  let armorGroup: THREE.Group | null = null;
  if (kind === 'armored') {
    armorGroup = new THREE.Group();
    const matArmor = new THREE.MeshStandardMaterial({
      color: 0x3b4859,
      roughness: 0.32,
      metalness: 0.75,
    });
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.54, 0.34), matArmor);
    vest.position.set(0, 1.12, 0);
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.34), matArmor);
    helm.position.set(0, 1.72, -0.04);
    armorGroup.add(vest, helm);
    root.add(armorGroup);
  }

  let coreMesh: THREE.Mesh | null = null;
  if (kind === 'exploder') {
    coreMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xff5226 })
    );
    coreMesh.position.set(0, 1.12, -0.14);
    root.add(coreMesh);
  }

  return {
    root,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    armorGroup,
    coreMesh,
    setHitFlash: (amount: number) => {
      matSkin.emissive.setHex(amount > 0.05 ? 0xff5226 : 0x000000);
      matSkin.emissiveIntensity = amount * 0.85;
    },
  };
}
