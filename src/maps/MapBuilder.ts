import * as THREE from 'three';
import { CollisionWorld } from '../physics/CollisionWorld';
import type { MapDefinition, MapPropDef, MaterialTag } from './MapTypes';
import { createUrbanMaterials, UrbanKit, VIENNA_LIGHT } from './UrbanKit';

const SOFT_EDGE_MATERIALS = new Set<MaterialTag>([
  'floor_tile', 'signal_glut', 'plaster_white', 'plaster_beige', 'raw_block', 'asphalt', 'paving', 'grass', 'hedge', 'wood',
]);

function createArchTexture(
  baseColor: string,
  lineColor: string,
  subLineColor: string,
  majorStep: number,
  subStep: number,
  noiseAmp: number,
  courtAccent = false
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  // Fine architectural concrete / stone micro-grain
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * noiseAmp;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  if (subStep > 0) {
    ctx.strokeStyle = subLineColor;
    ctx.lineWidth = 1;
    for (let p = 0; p < size; p += subStep) {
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

  if (majorStep > 0) {
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.5;
    for (let p = 0; p < size; p += majorStep) {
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

  // Subtle THE FINALS-style corner rivets / floor alignment crosses
  if (courtAccent) {
    ctx.fillStyle = 'rgba(255, 82, 38, 0.35)';
    for (let x = majorStep; x < size; x += majorStep) {
      for (let y = majorStep; y < size; y += majorStep) {
        ctx.fillRect(x - 5, y - 1, 10, 2);
        ctx.fillRect(x - 1, y - 5, 2, 10);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBannerTexture(label: string, subLabel = 'ALPINE ARENA'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#14171D';
  ctx.fillRect(0, 0, 256, 512);

  // Top & Bottom Signal-Glut header bands
  ctx.fillStyle = '#FF5226';
  ctx.fillRect(0, 0, 256, 36);
  ctx.fillRect(0, 482, 256, 30);

  // Subtle diagonal stripe pattern
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 10;
  for (let i = -256; i < 512; i += 36) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i + 180);
    ctx.stroke();
  }

  ctx.fillStyle = '#F6F4EF';
  ctx.font = '700 38px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VELOCITY', 128, 175);

  ctx.fillStyle = '#FF5226';
  ctx.fillRect(48, 200, 160, 4);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillText(label, 128, 258);

  ctx.fillStyle = 'rgba(246, 244, 239, 0.62)';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText(subLabel, 128, 302);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// World-space UV scaling so a 58m floor or wall tiles cleanly every `metersPerTile` meters instead of stretching!
function scaleBoxUVs(geo: THREE.BoxGeometry, w: number, h: number, d: number, metersPerTile = 3.5): void {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  // Face order in Three.js BoxGeometry: 0:+X (d x h), 1:-X (d x h), 2:+Y (w x d), 3:-Y (w x d), 4:+Z (w x h), 5:-Z (w x h)
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let face = 0; face < 6; face++) {
    const su = Math.max(0.25, dims[face][0] / metersPerTile);
    const sv = Math.max(0.25, dims[face][1] / metersPerTile);
    const base = face * 4;
    for (let v = 0; v < 4; v++) {
      uv.setXY(base + v, uv.getX(base + v) * su, uv.getY(base + v) * sv);
    }
  }
  uv.needsUpdate = true;
}

export class MapBuilder {
  private materials: Record<MaterialTag, THREE.MeshStandardMaterial>;
  private mapGroup = new THREE.Group();
  private skylineGroup = new THREE.Group();
  private lightGroup = new THREE.Group();

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private emergencyLights: THREE.PointLight[] = [];
  private scene: THREE.Scene;
  private urbanKit: UrbanKit;
  private environment: 'alpine' | 'vienna' = 'alpine';

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    const texWhite = createArchTexture('#F4F2EC', 'rgba(18,20,23,0.12)', 'rgba(18,20,23,0.04)', 128, 64, 7);
    const texConcrete = createArchTexture('#D6D2C9', 'rgba(18,20,23,0.16)', 'rgba(18,20,23,0.05)', 128, 64, 14);
    const texFloor = createArchTexture('#EAE7DF', 'rgba(18,20,23,0.14)', 'rgba(18,20,23,0.05)', 128, 32, 9, true);
    const texNavy = createArchTexture('#293848', 'rgba(255,255,255,0.1)', 'rgba(0,0,0,0.18)', 64, 16, 8);
    const texSand = createArchTexture('#CEC5B4', 'rgba(18,20,23,0.12)', 'rgba(18,20,23,0.04)', 128, 64, 11);

    this.materials = {
      arch_white: new THREE.MeshStandardMaterial({ map: texWhite, roughness: 0.72, metalness: 0.06 }),
      concrete: new THREE.MeshStandardMaterial({ map: texConcrete, roughness: 0.84, metalness: 0.05 }),
      charcoal: new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.38, metalness: 0.62 }),
      slate_navy: new THREE.MeshStandardMaterial({ map: texNavy, roughness: 0.52, metalness: 0.34 }),
      sand: new THREE.MeshStandardMaterial({ map: texSand, roughness: 0.76, metalness: 0.06 }),
      glass: new THREE.MeshStandardMaterial({
        color: 0x9cc4de,
        roughness: 0.08,
        metalness: 0.2,
        transparent: true,
        opacity: 0.38,
      }),
      signal_glut: new THREE.MeshStandardMaterial({
        color: 0xff5226,
        emissive: 0xff5226,
        emissiveIntensity: 0.24,
        roughness: 0.34,
        metalness: 0.18,
      }),
      floor_tile: new THREE.MeshStandardMaterial({ map: texFloor, roughness: 0.78, metalness: 0.06 }),
      ...createUrbanMaterials(),
    };
    this.urbanKit = new UrbanKit(this.materials);

    // Alpine Tactical Daylight Rig
    this.hemiLight = new THREE.HemisphereLight(0xe8eef5, 0xd6d1c7, 0.98);
    this.sunLight = new THREE.DirectionalLight(0xfffdf8, 2.4);
    this.sunLight.position.set(30, 52, 24);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 160;
    const d = 46;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;

    this.lightGroup.add(this.hemiLight, this.sunLight);
    scene.add(this.lightGroup);
    scene.add(this.skylineGroup);
    scene.add(this.mapGroup);

    this.buildSkylineBackdrop();
  }

  // Surrounding 360° THE FINALS × Mirror's Edge urban skyline & alpine horizon
  private buildSkylineBackdrop(): void {
    const matTowerWhite = new THREE.MeshStandardMaterial({ color: 0xefede7, roughness: 0.75 });
    const matTowerSlate = new THREE.MeshStandardMaterial({ color: 0x2c3542, roughness: 0.55, metalness: 0.25 });
    const matBandGlass = new THREE.MeshBasicMaterial({ color: 0x8bb6d6 });
    const matBeacon = new THREE.MeshBasicMaterial({ color: 0xff5226 });
    const matPeak = new THREE.MeshStandardMaterial({ color: 0xd9e3ee, roughness: 0.9 });

    const count = 26;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.04;
      const dist = 68 + (i % 4) * 16;
      const w = 11 + (i % 5) * 4.5;
      const d = 11 + ((i + 2) % 4) * 4;
      const h = 26 + ((i * 7) % 5) * 13;

      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        i % 3 === 0 ? matTowerSlate : matTowerWhite
      );
      tower.position.set(x, h * 0.5 - 12, z);
      tower.lookAt(0, tower.position.y, 0);
      this.skylineGroup.add(tower);

      // Glass penthouse crown + Signal-Glut aviation beacon
      const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 1.8, d * 1.02), matBandGlass);
      crown.position.set(x, h - 14.5, z);
      crown.rotation.copy(tower.rotation);
      this.skylineGroup.add(crown);

      if (i % 2 === 0) {
        const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6, 6), matTowerSlate);
        antenna.position.set(x, h - 9, z);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 6, 6), matBeacon);
        beacon.position.set(x, h - 5.8, z);
        this.skylineGroup.add(antenna, beacon);
      }
    }

    // Distant Alpine mountain peaks silhouette behind the skyline
    for (let m = 0; m < 10; m++) {
      const a = (m / 10) * Math.PI * 2 + 0.2;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(38 + (m % 3) * 12, 58 + (m % 2) * 18, 4), matPeak);
      peak.position.set(Math.cos(a) * 148, 12, Math.sin(a) * 148);
      peak.rotation.y = m * 0.7;
      this.skylineGroup.add(peak);
    }
  }

  buildMap(def: MapDefinition, world: CollisionWorld): void {
    this.clear();
    world.clear();
    world.bounds = { ...def.bounds };
    world.killPlaneY = def.killPlaneY;
    this.environment = def.environment ?? 'alpine';

    // 1. Structural Blocks with world-space UV tiling
    for (let i = 0; i < def.blocks.length; i++) {
      const b = def.blocks[i];
      const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
      scaleBoxUVs(geo, b.w, b.h, b.d, b.material === 'floor_tile' ? 4.0 : 3.5);
      const mesh = new THREE.Mesh(geo, this.materials[b.material]);
      mesh.position.set(b.x, b.y, b.z);
      mesh.castShadow = b.material !== 'glass' && b.material !== 'floor_tile' && b.h > 0.1;
      mesh.receiveShadow = true;
      if (b.visible !== false) this.mapGroup.add(mesh);

      if (b.visible !== false && !SOFT_EDGE_MATERIALS.has(b.material)) {
        const edges = new THREE.EdgesGeometry(geo);
        const lineMat = new THREE.LineBasicMaterial({
          color: b.material === 'glass' ? 0xffffff : 0x121417,
          transparent: true,
          opacity: b.material === 'glass' ? 0.45 : 0.14,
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

    // 2. Sloped Ramps with safety side curbs & Signal-Glut route chevrons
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
          ? new THREE.BoxGeometry(slopeLen, 0.26, depthZ)
          : new THREE.BoxGeometry(widthX, 0.26, slopeLen);
      scaleBoxUVs(
        rampGeo,
        r.axis === 'x' ? slopeLen : widthX,
        0.26,
        r.axis === 'x' ? depthZ : slopeLen,
        2.5
      );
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

      // Dual Signal-Glut side rails along every ramp
      const sideOffset = (r.axis === 'x' ? depthZ : widthX) * 0.5 - 0.08;
      for (const s of [-1, 1]) {
        const trimGeo =
          r.axis === 'x'
            ? new THREE.BoxGeometry(slopeLen, 0.1, 0.12)
            : new THREE.BoxGeometry(0.12, 0.1, slopeLen);
        const trim = new THREE.Mesh(trimGeo, this.materials.signal_glut);
        trim.position.copy(rampMesh.position);
        trim.position.y += 0.15;
        if (r.axis === 'x') trim.position.z += s * sideOffset;
        else trim.position.x += s * sideOffset;
        trim.rotation.copy(rampMesh.rotation);
        this.mapGroup.add(trim);
      }
    }

    // 3. Detailed Multi-Part Architectural & Tactical Props
    if (def.props) {
      this.urbanKit.begin(this.mapGroup, world);
      for (const prop of def.props) {
        if (!this.urbanKit.build(prop)) this.buildProp(prop, world);
      }
      this.urbanKit.finish(this.environment === 'vienna');
    }

    // 4. Jump/Boost Pads with glowing inner chevron core
    for (let i = 0; i < def.jumpPads.length; i++) {
      const pad = def.jumpPads[i];
      world.addJumpPad(pad);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(pad.radius, pad.radius * 1.12, 0.18, 22),
        this.materials.charcoal
      );
      base.position.set(pad.x, pad.y + 0.09, pad.z);
      const ringOuter = new THREE.Mesh(
        new THREE.RingGeometry(pad.radius * 0.62, pad.radius * 0.9, 24),
        new THREE.MeshBasicMaterial({ color: 0xff5226, side: THREE.DoubleSide })
      );
      ringOuter.rotation.x = -Math.PI * 0.5;
      ringOuter.position.set(pad.x, pad.y + 0.19, pad.z);
      const core = new THREE.Mesh(
        new THREE.CircleGeometry(pad.radius * 0.35, 18),
        new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
      );
      core.rotation.x = -Math.PI * 0.5;
      core.position.set(pad.x, pad.y + 0.195, pad.z);
      this.mapGroup.add(base, ringOuter, core);
    }

    // 5. Emergency point lights for Zombies Night-Blue Floodlight mode
    for (const st of def.zombieStations) {
      const pt = new THREE.PointLight(0xff6b2b, 0, 19, 1.5);
      pt.position.set(st.x, st.y + 2.9, st.z);
      this.lightGroup.add(pt);
      this.emergencyLights.push(pt);
    }

    this.setAtmosphere('daylight');
  }

  private buildProp(prop: MapPropDef, world: CollisionWorld): void {
    switch (prop.kind) {
      case 'iso_container': {
        const len = 8.6;
        const wid = 3.0;
        const hgt = 3.0;
        const w = prop.axis === 'x' ? len : wid;
        const d = prop.axis === 'x' ? wid : len;

        const matMap: Record<typeof prop.theme, THREE.MeshStandardMaterial> = {
          navy: this.materials.slate_navy,
          white: this.materials.arch_white,
          glut: this.materials.signal_glut,
          sand: this.materials.sand,
          charcoal: this.materials.charcoal,
        };
        const bodyMat = matMap[prop.theme];
        const g = new THREE.Group();
        g.position.set(prop.x, prop.y, prop.z);
        if (prop.axis === 'x') g.rotation.y = Math.PI * 0.5;

        if (prop.openThrough) {
          // Open walk-through / slide-through ISO container!
          const wallT = 0.22;
          const wallL = new THREE.Mesh(new THREE.BoxGeometry(wallT, hgt, len), bodyMat);
          wallL.position.set(-wid * 0.5 + wallT * 0.5, hgt * 0.5, 0);
          wallL.castShadow = true;
          wallL.receiveShadow = true;
          const wallR = wallL.clone();
          wallR.position.x = wid * 0.5 - wallT * 0.5;
          const roof = new THREE.Mesh(new THREE.BoxGeometry(wid, 0.22, len), bodyMat);
          roof.position.set(0, hgt - 0.11, 0);
          roof.castShadow = true;
          roof.receiveShadow = true;
          const floorPlate = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.2, 0.08, len), this.materials.charcoal);
          floorPlate.position.set(0, 0.04, 0);
          floorPlate.receiveShadow = true;
          const strip = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.06, len * 0.85),
            new THREE.MeshBasicMaterial({ color: 0xff5226 })
          );
          strip.position.set(0, hgt - 0.23, 0);
          g.add(wallL, wallR, roof, floorPlate, strip);

          // Accurate colliders for left wall, right wall, and roof so players can sprint through AND climb on top!
          if (prop.axis === 'z') {
            world.addBox({
              minX: prop.x - wid * 0.5,
              maxX: prop.x - wid * 0.5 + wallT,
              minY: prop.y,
              maxY: prop.y + hgt,
              minZ: prop.z - len * 0.5,
              maxZ: prop.z + len * 0.5,
              vaultable: false,
            });
            world.addBox({
              minX: prop.x + wid * 0.5 - wallT,
              maxX: prop.x + wid * 0.5,
              minY: prop.y,
              maxY: prop.y + hgt,
              minZ: prop.z - len * 0.5,
              maxZ: prop.z + len * 0.5,
              vaultable: false,
            });
          } else {
            world.addBox({
              minX: prop.x - len * 0.5,
              maxX: prop.x + len * 0.5,
              minY: prop.y,
              maxY: prop.y + hgt,
              minZ: prop.z - wid * 0.5,
              maxZ: prop.z - wid * 0.5 + wallT,
              vaultable: false,
            });
            world.addBox({
              minX: prop.x - len * 0.5,
              maxX: prop.x + len * 0.5,
              minY: prop.y,
              maxY: prop.y + hgt,
              minZ: prop.z + wid * 0.5 - wallT,
              maxZ: prop.z + wid * 0.5,
              vaultable: false,
            });
          }
          world.addBox({
            minX: prop.x - w * 0.5,
            maxX: prop.x + w * 0.5,
            minY: prop.y + hgt - 0.24,
            maxY: prop.y + hgt,
            minZ: prop.z - d * 0.5,
            maxZ: prop.z + d * 0.5,
            vaultable: false,
          });
        } else {
          const core = new THREE.Mesh(new THREE.BoxGeometry(wid, hgt, len), bodyMat);
          core.position.y = hgt * 0.5;
          core.castShadow = true;
          core.receiveShadow = true;
          g.add(core);

          // Chrome door locking bars on both ends
          const barMat = new THREE.MeshStandardMaterial({ color: 0xc8cdd4, roughness: 0.25, metalness: 0.9 });
          for (const endZ of [-len * 0.5 - 0.03, len * 0.5 + 0.03]) {
            for (const bx of [-0.65, -0.22, 0.22, 0.65]) {
              const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, hgt * 0.88, 6), barMat);
              bar.position.set(bx, hgt * 0.5, endZ);
              g.add(bar);
            }
          }

          world.addBox({
            minX: prop.x - w * 0.5,
            maxX: prop.x + w * 0.5,
            minY: prop.y,
            maxY: prop.y + hgt,
            minZ: prop.z - d * 0.5,
            maxZ: prop.z + d * 0.5,
            vaultable: false,
          });
        }

        // Corrugated vertical side ribs + corner steel posts
        for (let rz = -len * 0.42; rz <= len * 0.42; rz += 0.62) {
          const ribL = new THREE.Mesh(new THREE.BoxGeometry(0.08, hgt * 0.88, 0.22), bodyMat);
          ribL.position.set(-wid * 0.5 - 0.02, hgt * 0.5, rz);
          const ribR = ribL.clone();
          ribR.position.x = wid * 0.5 + 0.02;
          g.add(ribL, ribR);
        }
        for (const cx of [-wid * 0.5, wid * 0.5]) {
          for (const cz of [-len * 0.5, len * 0.5]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, hgt + 0.04, 0.22), this.materials.charcoal);
            post.position.set(cx, hgt * 0.5, cz);
            g.add(post);
          }
        }
        this.mapGroup.add(g);
        break;
      }

      case 'slide_gate': {
        // Low tactical portal: bottom clearance at y + 1.22m blocks standing (1.8m), allows Omni-Slide (1.05m) / Dive (0.78m)!
        const span = prop.width ?? 4.2;
        const g = new THREE.Group();
        g.position.set(prop.x, prop.y, prop.z);
        if (prop.axis === 'z') g.rotation.y = Math.PI * 0.5;

        const postL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.7, 0.45), this.materials.charcoal);
        postL.position.set(-span * 0.5, 1.35, 0);
        postL.castShadow = true;
        const postR = postL.clone();
        postR.position.x = span * 0.5;

        const header = new THREE.Mesh(new THREE.BoxGeometry(span + 0.32, 1.35, 0.42), this.materials.arch_white);
        header.position.set(0, 1.92, 0);
        header.castShadow = true;

        const hazardBar = new THREE.Mesh(
          new THREE.BoxGeometry(span - 0.1, 0.16, 0.46),
          this.materials.signal_glut
        );
        hazardBar.position.set(0, 1.28, 0);
        g.add(postL, postR, header, hazardBar);
        this.mapGroup.add(g);

        const w = prop.axis === 'x' ? span : 0.46;
        const d = prop.axis === 'x' ? 0.46 : span;
        // Upper barrier collider leaving 1.22m slide clearance underneath!
        world.addBox({
          minX: prop.x - w * 0.5,
          maxX: prop.x + w * 0.5,
          minY: prop.y + 1.22,
          maxY: prop.y + 2.65,
          minZ: prop.z - d * 0.5,
          maxZ: prop.z + d * 0.5,
          vaultable: false,
        });
        break;
      }

      case 'jersey_barrier': {
        const len = prop.length ?? 3.8;
        const g = new THREE.Group();
        g.position.set(prop.x, prop.y, prop.z);
        if (prop.axis === 'z') g.rotation.y = Math.PI * 0.5;

        const base = new THREE.Mesh(new THREE.BoxGeometry(len, 0.45, 0.72), this.materials.concrete);
        base.position.y = 0.225;
        base.castShadow = true;
        const upper = new THREE.Mesh(new THREE.BoxGeometry(len, 0.75, 0.42), this.materials.concrete);
        upper.position.y = 0.8;
        upper.castShadow = true;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(len * 0.96, 0.1, 0.45), this.materials.signal_glut);
        stripe.position.y = 1.12;
        g.add(base, upper, stripe);
        this.mapGroup.add(g);

        const w = prop.axis === 'x' ? len : 0.7;
        const d = prop.axis === 'x' ? 0.7 : len;
        world.addBox({
          minX: prop.x - w * 0.5,
          maxX: prop.x + w * 0.5,
          minY: prop.y,
          maxY: prop.y + 1.18,
          minZ: prop.z - d * 0.5,
          maxZ: prop.z + d * 0.5,
          vaultable: true,
        });
        break;
      }

      case 'hvac_cluster': {
        const g = new THREE.Group();
        g.position.set(prop.x, prop.y, prop.z);
        const housing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.75, 2.2), this.materials.concrete);
        housing.position.y = 0.875;
        housing.castShadow = true;
        housing.receiveShadow = true;
        for (const fx of [-0.78, 0.78]) {
          const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.58, 0.22, 16), this.materials.charcoal);
          shroud.position.set(fx, 1.82, 0);
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.25, 12), this.materials.signal_glut);
          hub.position.set(fx, 1.83, 0);
          g.add(shroud, hub);
        }
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.6, 12), this.materials.charcoal);
        pipe.rotation.z = Math.PI * 0.5;
        pipe.position.set(0, 1.2, 1.15);
        g.add(housing, pipe);
        this.mapGroup.add(g);

        world.addBox({
          minX: prop.x - 1.6,
          maxX: prop.x + 1.6,
          minY: prop.y,
          maxY: prop.y + 1.85,
          minZ: prop.z - 1.15,
          maxZ: prop.z + 1.15,
          vaultable: true,
        });
        break;
      }

      case 'floodlight_tower': {
        const h = prop.height ?? 11.5;
        const g = new THREE.Group();
        g.position.set(prop.x, prop.y, prop.z);
        g.rotation.y = prop.yaw;

        const mast = new THREE.Mesh(new THREE.BoxGeometry(0.45, h, 0.45), this.materials.charcoal);
        mast.position.y = h * 0.5;
        mast.castShadow = true;
        const crossBar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.3, 0.35), this.materials.charcoal);
        crossBar.position.set(0, h, 0);
        const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff8e7 });
        for (const lx of [-1.2, -0.4, 0.4, 1.2]) {
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.22), lampMat);
          lamp.position.set(lx, h + 0.2, 0.16);
          lamp.rotation.x = 0.32;
          g.add(lamp);
        }
        g.add(mast, crossBar);
        this.mapGroup.add(g);

        world.addBox({
          minX: prop.x - 0.35,
          maxX: prop.x + 0.35,
          minY: prop.y,
          maxY: prop.y + h,
          minZ: prop.z - 0.35,
          maxZ: prop.z + 0.35,
          vaultable: false,
        });
        break;
      }

      case 'glass_canopy': {
        const h = prop.height ?? 4.2;
        const g = new THREE.Group();
        g.position.set(prop.x, prop.y, prop.z);
        const glassPane = new THREE.Mesh(new THREE.BoxGeometry(prop.w, 0.12, prop.d), this.materials.glass);
        glassPane.position.y = h;
        const frameN = new THREE.Mesh(new THREE.BoxGeometry(prop.w + 0.2, 0.22, 0.22), this.materials.charcoal);
        frameN.position.set(0, h, -prop.d * 0.5);
        const frameS = frameN.clone();
        frameS.position.z = prop.d * 0.5;
        const frameW = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, prop.d), this.materials.charcoal);
        frameW.position.set(-prop.w * 0.5, h, 0);
        const frameE = frameW.clone();
        frameE.position.x = prop.w * 0.5;
        g.add(glassPane, frameN, frameS, frameW, frameE);
        this.mapGroup.add(g);
        break;
      }

      case 'arena_banner': {
        const g = new THREE.Group();
        g.position.set(prop.x, prop.y, prop.z);
        g.rotation.y = prop.yaw;
        const tex = createBannerTexture(prop.label, prop.subLabel);
        const bannerMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.2), bannerMat);
        const barTop = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.14), this.materials.charcoal);
        barTop.position.y = 2.65;
        const barBot = barTop.clone();
        barBot.position.y = -2.65;
        g.add(panel, barTop, barBot);
        this.mapGroup.add(g);
        break;
      }
    }
  }

  setAtmosphere(mode: 'daylight' | 'zombies_night'): void {
    this.applyBaseAtmosphere(mode);
    const vienna = this.environment === 'vienna';
    this.skylineGroup.visible = !vienna;
    this.urbanKit.setNight(mode === 'zombies_night');
    const sun = vienna ? VIENNA_LIGHT.sunPosition : ([30, 52, 24] as const);
    this.sunLight.position.set(sun[0], sun[1], sun[2]);
    const extent = vienna ? VIENNA_LIGHT.shadowExtent : 46;
    const cam = this.sunLight.shadow.camera;
    if (cam.right !== extent) {
      cam.left = cam.bottom = -extent;
      cam.right = cam.top = extent;
      cam.updateProjectionMatrix();
    }
    if (vienna && mode === 'daylight') {
      this.scene.background = new THREE.Color(VIENNA_LIGHT.sky);
      this.scene.fog = new THREE.Fog(VIENNA_LIGHT.haze, 110, 260);
      this.scene.environmentIntensity = 0.42;
      this.hemiLight.color.setHex(0xcfe2fa);
      this.hemiLight.groundColor.setHex(0xa59d8c);
      this.hemiLight.intensity = 0.8;
      this.sunLight.color.setHex(0xfff1d8);
      this.sunLight.intensity = 2.6;
    }
  }

  private applyBaseAtmosphere(mode: 'daylight' | 'zombies_night'): void {
    if (mode === 'daylight') {
      this.scene.background = new THREE.Color(0xd6e5f5);
      this.scene.fog = new THREE.Fog(0xe7e9ec, 72, 195);
      this.scene.environmentIntensity = 0.82;
      this.hemiLight.color.setHex(0xeaf0f7);
      this.hemiLight.groundColor.setHex(0xd6d1c7);
      this.hemiLight.intensity = 1.0;
      this.sunLight.color.setHex(0xfffdf8);
      this.sunLight.intensity = 2.45;
      this.materials.signal_glut.emissiveIntensity = 0.22;
      this.skylineGroup.visible = true;
      for (const l of this.emergencyLights) l.intensity = 0;
    } else {
      this.scene.background = new THREE.Color(0x111722);
      this.scene.fog = new THREE.Fog(0x111722, 32, 145);
      this.scene.environmentIntensity = 0.38;
      this.hemiLight.color.setHex(0x6f96cf);
      this.hemiLight.groundColor.setHex(0x202938);
      this.hemiLight.intensity = 0.88;
      this.sunLight.color.setHex(0x93b4e8);
      this.sunLight.intensity = 1.5;
      this.materials.signal_glut.emissiveIntensity = 0.78;
      this.skylineGroup.visible = true;
      for (const l of this.emergencyLights) l.intensity = 4.4;
    }
  }

  clear(): void {
    while (this.mapGroup.children.length > 0) {
      const child = this.mapGroup.children[0];
      this.mapGroup.remove(child);
      // Materials are shared between maps, geometry is not: free it or every map switch leaks GPU memory
      child.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose();
      });
    }
    for (const l of this.emergencyLights) {
      this.lightGroup.remove(l);
    }
    this.emergencyLights = [];
  }
}
