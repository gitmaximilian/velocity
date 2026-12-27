import * as THREE from 'three';
import { CollisionWorld } from '../physics/CollisionWorld';
import type { MapDefinition, MaterialTag } from './MapTypes';

function createArchTexture(baseColor: string, lineColor: string, gridStep: number, noiseAmp: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural surface grain
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * noiseAmp;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  // Crisp architectural panel grid seams
  if (gridStep > 0) {
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2;
    for (let p = 0; p < size; p += gridStep) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class MapBuilder {
  private materials: Record<MaterialTag, THREE.MeshStandardMaterial>;
  private mapGroup = new THREE.Group();
  private lightGroup = new THREE.Group();

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private emergencyLights: THREE.PointLight[] = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    const texWhite = createArchTexture('#F4F2EC', 'rgba(18,20,23,0.06)', 64, 7);
    const texConcrete = createArchTexture('#D8D5CD', 'rgba(18,20,23,0.08)', 128, 13);
    const texFloor = createArchTexture('#EAE7DF', 'rgba(18,20,23,0.09)', 64, 8);
    const texNavy = createArchTexture('#2B3A4A', 'rgba(255,255,255,0.07)', 32, 8);
    const texSand = createArchTexture('#CFC7B8', 'rgba(18,20,23,0.07)', 64, 10);

    this.materials = {
      arch_white: new THREE.MeshStandardMaterial({ map: texWhite, roughness: 0.78, metalness: 0.05 }),
      concrete: new THREE.MeshStandardMaterial({ map: texConcrete, roughness: 0.86, metalness: 0.04 }),
      charcoal: new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.45, metalness: 0.55 }),
      slate_navy: new THREE.MeshStandardMaterial({ map: texNavy, roughness: 0.58, metalness: 0.28 }),
      sand: new THREE.MeshStandardMaterial({ map: texSand, roughness: 0.8, metalness: 0.05 }),
      glass: new THREE.MeshStandardMaterial({
        color: 0xa8c5da,
        roughness: 0.14,
        metalness: 0.12,
        transparent: true,
        opacity: 0.36,
      }),
      signal_glut: new THREE.MeshStandardMaterial({
        color: 0xff5226,
        emissive: 0xff5226,
        emissiveIntensity: 0.18,
        roughness: 0.38,
        metalness: 0.15,
      }),
      floor_tile: new THREE.MeshStandardMaterial({ map: texFloor, roughness: 0.82, metalness: 0.05 }),
    };

    // Alpine Tactical Daylight Rig
    this.hemiLight = new THREE.HemisphereLight(0xe8eef5, 0xd6d1c7, 0.95);
    this.sunLight = new THREE.DirectionalLight(0xfffdf8, 2.35);
    this.sunLight.position.set(28, 46, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 140;
    const d = 44;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;

    this.lightGroup.add(this.hemiLight, this.sunLight);
    scene.add(this.lightGroup);
    scene.add(this.mapGroup);
  }

  buildMap(def: MapDefinition, world: CollisionWorld): void {
    this.clear();
    world.clear();
    world.bounds = { ...def.bounds };
    world.killPlaneY = def.killPlaneY;

    // Blocks
    for (let i = 0; i < def.blocks.length; i++) {
      const b = def.blocks[i];
      const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
      const baseMat = this.materials[b.material];

      // Scale UV tiling proportionally so concrete/grid never stretches
      const mat = baseMat;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(b.x, b.y, b.z);
      mesh.castShadow = b.material !== 'glass' && b.material !== 'floor_tile';
      mesh.receiveShadow = true;
      this.mapGroup.add(mesh);

      // Subtle architectural edge crispness (THE FINALS / Mirror's Edge clarity)
      if (b.material !== 'floor_tile' && b.material !== 'signal_glut') {
        const edges = new THREE.EdgesGeometry(geo);
        const lineMat = new THREE.LineBasicMaterial({
          color: b.material === 'glass' ? 0xffffff : 0x121417,
          transparent: true,
          opacity: b.material === 'glass' ? 0.42 : 0.13,
        });
        const wire = new THREE.LineSegments(edges, lineMat);
        wire.position.copy(mesh.position);
        this.mapGroup.add(wire);
      }

      if (b.collidable !== false) {
        world.addBox({
          minX: b.x - b.w * 0.5,
          maxX: b.x + b.w * 0.5,
          minY: b.y - b.h * 0.5,
          maxY: b.y + b.h * 0.5,
          minZ: b.z - b.d * 0.5,
          maxZ: b.z + b.d * 0.5,
          vaultable: b.vaultable,
        });
      }
    }

    // Sloped Ramps (Visual wedge + CollisionWorld RampCollider)
    for (let i = 0; i < def.ramps.length; i++) {
      const r = def.ramps[i];
      world.addRamp(r);

      const widthX = r.maxX - r.minX;
      const depthZ = r.maxZ - r.minZ;
      const rise = r.yEnd - r.yStart;
      const run = r.axis === 'x' ? widthX : depthZ;
      const slopeLen = Math.hypot(run, rise);
      const angle = Math.atan2(rise, run);

      const rampGeo =
        r.axis === 'x'
          ? new THREE.BoxGeometry(slopeLen, 0.24, depthZ)
          : new THREE.BoxGeometry(widthX, 0.24, slopeLen);
      const rampMesh = new THREE.Mesh(rampGeo, this.materials[r.material]);
      rampMesh.position.set(
        (r.minX + r.maxX) * 0.5,
        (r.yStart + r.yEnd) * 0.5 - 0.1,
        (r.minZ + r.maxZ) * 0.5
      );
      if (r.axis === 'x') {
        rampMesh.rotation.z = angle;
      } else {
        rampMesh.rotation.x = -angle;
      }
      rampMesh.castShadow = true;
      rampMesh.receiveShadow = true;
      this.mapGroup.add(rampMesh);

      // Signal-Glut edge trim strip along ramp side for instant route readability
      const trimGeo =
        r.axis === 'x'
          ? new THREE.BoxGeometry(slopeLen, 0.08, 0.1)
          : new THREE.BoxGeometry(0.1, 0.08, slopeLen);
      const trim = new THREE.Mesh(trimGeo, this.materials.signal_glut);
      trim.position.copy(rampMesh.position);
      trim.position.y += 0.14;
      trim.rotation.copy(rampMesh.rotation);
      this.mapGroup.add(trim);
    }

    // Tactical Jump/Boost Pads (marked with Signal-Glut ring)
    for (let i = 0; i < def.jumpPads.length; i++) {
      const pad = def.jumpPads[i];
      world.addJumpPad(pad);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(pad.radius, pad.radius * 1.1, 0.16, 18),
        this.materials.charcoal
      );
      base.position.set(pad.x, pad.y + 0.08, pad.z);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(pad.radius * 0.58, pad.radius * 0.88, 24),
        new THREE.MeshBasicMaterial({ color: 0xff5226, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.set(pad.x, pad.y + 0.17, pad.z);
      this.mapGroup.add(base, ring);
    }

    // Emergency point lights used during Zombies Floodlight Night-Blue atmosphere
    for (const st of def.zombieStations) {
      const pt = new THREE.PointLight(0xff6b2b, 0, 18, 1.5);
      pt.position.set(st.x, st.y + 2.8, st.z);
      this.lightGroup.add(pt);
      this.emergencyLights.push(pt);
    }

    this.setAtmosphere('daylight');
  }

  setAtmosphere(mode: 'daylight' | 'zombies_night'): void {
    if (mode === 'daylight') {
      this.scene.background = new THREE.Color(0xdce8f5);
      this.scene.fog = new THREE.Fog(0xebeae4, 48, 128);
      this.scene.environmentIntensity = 0.78;
      this.hemiLight.color.setHex(0xe8eef5);
      this.hemiLight.groundColor.setHex(0xd6d1c7);
      this.hemiLight.intensity = 0.98;
      this.sunLight.color.setHex(0xfffdf8);
      this.sunLight.intensity = 2.35;
      this.materials.signal_glut.emissiveIntensity = 0.18;
      for (const l of this.emergencyLights) l.intensity = 0;
    } else {
      // Floodlight Night-Blue (#141A24) with crisp edge readability + warm emergency lights
      this.scene.background = new THREE.Color(0x141a24);
      this.scene.fog = new THREE.Fog(0x141a24, 24, 86);
      this.scene.environmentIntensity = 0.36;
      this.hemiLight.color.setHex(0x6f96cf);
      this.hemiLight.groundColor.setHex(0x242e3d);
      this.hemiLight.intensity = 0.85;
      this.sunLight.color.setHex(0x93b4e8);
      this.sunLight.intensity = 1.45;
      this.materials.signal_glut.emissiveIntensity = 0.72;
      for (const l of this.emergencyLights) l.intensity = 4.2;
    }
  }

  clear(): void {
    while (this.mapGroup.children.length > 0) {
      const child = this.mapGroup.children[0];
      this.mapGroup.remove(child);
    }
    for (const l of this.emergencyLights) {
      this.lightGroup.remove(l);
    }
    this.emergencyLights = [];
  }
}
