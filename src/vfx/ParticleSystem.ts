import * as THREE from 'three';

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  rotSpeed: number;
}

interface TracerBeam {
  line: THREE.Line;
  positions: Float32Array;
  life: number;
  maxLife: number;
}

const MAX_SPARKS = 140;
const MAX_SHELLS = 36;
const MAX_TRACERS = 28;

export class ParticleSystem {
  private sparks: SparkParticle[] = [];
  private sparkCursor = 0;

  private shells: SparkParticle[] = [];
  private shellCursor = 0;

  private tracers: TracerBeam[] = [];
  private tracerCursor = 0;

  private muzzleLight: THREE.PointLight;
  private muzzleLightTimer = 0;

  constructor(scene: THREE.Scene) {
    const sparkGeo = new THREE.BoxGeometry(0.045, 0.045, 0.045);
    for (let i = 0; i < MAX_SPARKS; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff5226, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.sparks.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.3,
        gravity: 14,
        rotSpeed: 8,
      });
    }

    // Gleaming brass shell casings (#D4AF37)
    const shellGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.024, 6);
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.25,
      metalness: 0.88,
    });
    for (let i = 0; i < MAX_SHELLS; i++) {
      const mesh = new THREE.Mesh(shellGeo, shellMat);
      mesh.visible = false;
      scene.add(mesh);
      this.shells.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.7,
        gravity: 15,
        rotSpeed: 18,
      });
    }

    for (let i = 0; i < MAX_TRACERS; i++) {
      const positions = new Float32Array(6);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({ color: 0xffe4b5, transparent: true, opacity: 0.85 });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      this.tracers.push({ line, positions, life: 0, maxLife: 0.07 });
    }

    this.muzzleLight = new THREE.PointLight(0xffa447, 0, 7);
    scene.add(this.muzzleLight);
  }

  spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex = 0xffe4b5, duration = 0.065): void {
    const tr = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % MAX_TRACERS;
    tr.positions[0] = start.x;
    tr.positions[1] = start.y;
    tr.positions[2] = start.z;
    tr.positions[3] = end.x;
    tr.positions[4] = end.y;
    tr.positions[5] = end.z;
    (tr.line.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (tr.line.material as THREE.LineBasicMaterial).color.setHex(colorHex);
    (tr.line.material as THREE.LineBasicMaterial).opacity = 0.9;
    tr.life = duration;
    tr.maxLife = duration;
    tr.line.visible = true;
  }

  spawnMuzzleFlash(pos: THREE.Vector3, suppressed: boolean): void {
    if (suppressed) return;
    this.muzzleLight.position.copy(pos);
    this.muzzleLight.intensity = 3.2;
    this.muzzleLightTimer = 0.045;
  }

  spawnShellCasing(pos: THREE.Vector3, rightDir: THREE.Vector3, upDir: THREE.Vector3): void {
    const sh = this.shells[this.shellCursor];
    this.shellCursor = (this.shellCursor + 1) % MAX_SHELLS;
    sh.mesh.position.copy(pos);
    sh.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    sh.vel
      .copy(rightDir)
      .multiplyScalar(2.4 + Math.random() * 1.1)
      .addScaledVector(upDir, 1.5 + Math.random() * 0.8);
    sh.life = 0.72;
    sh.maxLife = 0.72;
    sh.mesh.visible = true;
  }

  spawnImpactBurst(point: THREE.Vector3, normal: THREE.Vector3, colorHex = 0xffb366, count = 6): void {
    for (let i = 0; i < count; i++) {
      const sp = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
      sp.mesh.position.copy(point);
      sp.mesh.scale.setScalar(0.8 + Math.random() * 0.7);
      (sp.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = 1;
      sp.vel.set(
        normal.x * 2.5 + (Math.random() - 0.5) * 4.5,
        normal.y * 2.5 + Math.random() * 3.5,
        normal.z * 2.5 + (Math.random() - 0.5) * 4.5
      );
      sp.life = 0.24 + Math.random() * 0.16;
      sp.maxLife = sp.life;
      sp.gravity = 14;
      sp.mesh.visible = true;
    }
  }

  spawnExplosion(point: THREE.Vector3, colorHex = 0xff5226): void {
    this.spawnImpactBurst(point, new THREE.Vector3(0, 1, 0), colorHex, 22);
    this.muzzleLight.position.copy(point);
    this.muzzleLight.intensity = 6.5;
    this.muzzleLightTimer = 0.14;
  }

  update(dt: number): void {
    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer = Math.max(0, this.muzzleLightTimer - dt);
      this.muzzleLight.intensity = (this.muzzleLightTimer / 0.045) * 3.0;
    } else if (this.muzzleLight.intensity > 0) {
      this.muzzleLight.intensity = 0;
    }

    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i];
      if (sp.life <= 0) continue;
      sp.life -= dt;
      if (sp.life <= 0) {
        sp.mesh.visible = false;
        continue;
      }
      sp.vel.y -= sp.gravity * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.rotation.x += sp.rotSpeed * dt;
      sp.mesh.rotation.y += sp.rotSpeed * dt;
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = sp.life / sp.maxLife;
    }

    for (let i = 0; i < this.shells.length; i++) {
      const sh = this.shells[i];
      if (sh.life <= 0) continue;
      sh.life -= dt;
      if (sh.life <= 0) {
        sh.mesh.visible = false;
        continue;
      }
      sh.vel.y -= sh.gravity * dt;
      sh.mesh.position.addScaledVector(sh.vel, dt);
      sh.mesh.rotation.x += sh.rotSpeed * dt;
      sh.mesh.rotation.z += sh.rotSpeed * 0.7 * dt;
    }

    for (let i = 0; i < this.tracers.length; i++) {
      const tr = this.tracers[i];
      if (tr.life <= 0) continue;
      tr.life -= dt;
      if (tr.life <= 0) {
        tr.line.visible = false;
        continue;
      }
      (tr.line.material as THREE.LineBasicMaterial).opacity = (tr.life / tr.maxLife) * 0.9;
    }
  }
}
