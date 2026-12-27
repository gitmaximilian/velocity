import * as THREE from 'three';
import type { PlayerStance } from '../core/EventBus';
import type { HitboxTarget } from '../physics/Raycaster';

function createNameplateSprite(name: string, friendly: boolean): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = friendly ? 'rgba(14, 165, 233, 0.88)' : 'rgba(255, 82, 38, 0.9)';
  ctx.beginPath();
  ctx.roundRect(16, 12, 224, 40, 10);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 24px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 14), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: !friendly });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.4, 0.35, 1);
  sprite.position.set(0, 2.18, 0);
  return sprite;
}

export class RemoteOperatorMesh {
  public id: string;
  public name: string;
  public root = new THREE.Group();
  private bodyPivot = new THREE.Group();
  private gunMesh: THREE.Mesh;
  private leftLeg: THREE.Mesh;
  private rightLeg: THREE.Mesh;
  private walkPhase = 0;
  private scene: THREE.Scene;

  constructor(id: string, name: string, friendly: boolean, scene: THREE.Scene) {
    this.id = id;
    this.name = name;
    this.scene = scene;

    const accent = friendly ? 0x0ea5e9 : 0xff5226;
    const matBody = new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.55, metalness: 0.3 });
    const matVest = new THREE.MeshStandardMaterial({ color: 0xb8a17e, roughness: 0.65 });
    const matAccent = new THREE.MeshBasicMaterial({ color: accent });

    const legGeo = new THREE.BoxGeometry(0.18, 0.78, 0.2);
    this.leftLeg = new THREE.Mesh(legGeo, matBody);
    this.leftLeg.position.set(-0.14, 0.39, 0);
    this.rightLeg = new THREE.Mesh(legGeo, matBody);
    this.rightLeg.position.set(0.14, 0.39, 0);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.68, 0.28), matBody);
    torso.position.set(0, 1.12, 0);
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.32), matVest);
    vest.position.set(0, 1.15, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), matBody);
    head.position.set(0, 1.62, 0);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.06), matAccent);
    visor.position.set(0, 1.64, -0.14);

    this.gunMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.09, 0.68),
      new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.35, metalness: 0.8 })
    );
    this.gunMesh.position.set(0.26, 1.2, -0.32);

    this.bodyPivot.add(this.leftLeg, this.rightLeg, torso, vest, head, visor, this.gunMesh);
    const plate = createNameplateSprite(name, friendly);
    this.root.add(this.bodyPivot, plate);
    scene.add(this.root);
  }

  updatePose(
    dt: number,
    pos: THREE.Vector3,
    yaw: number,
    stance: PlayerStance,
    speed: number,
    visible: boolean
  ): void {
    this.root.visible = visible;
    if (!visible) return;
    this.root.position.copy(pos);
    this.root.rotation.y = yaw;

    // Authentic 3rd-person Omnimovement visual poses (Stand, Tac-Sprint, Slide, Mid-Air Dive, Downed)
    if (stance === 'dive') {
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, -1.25, Math.min(1, dt * 14));
      this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, 0.55, Math.min(1, dt * 14));
    } else if (stance === 'slide') {
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, 0.62, Math.min(1, dt * 14));
      this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, -0.32, Math.min(1, dt * 14));
    } else if (stance === 'downed') {
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, 1.15, Math.min(1, dt * 10));
      this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, 0.22, Math.min(1, dt * 10));
    } else {
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(
        this.bodyPivot.rotation.x,
        stance === 'tac_sprint' ? -0.14 : 0,
        Math.min(1, dt * 12)
      );
      this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, 0, Math.min(1, dt * 12));
    }

    if (speed > 0.6 && stance !== 'slide' && stance !== 'dive') {
      this.walkPhase += dt * speed * 1.8;
      this.leftLeg.rotation.x = Math.sin(this.walkPhase) * 0.55;
      this.rightLeg.rotation.x = -Math.sin(this.walkPhase) * 0.55;
    } else {
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
    }
  }

  getHitbox(alive: boolean): HitboxTarget {
    const p = this.root.position;
    return {
      id: this.id,
      kind: 'remote_player',
      alive,
      headBox: {
        minX: p.x - 0.24,
        maxX: p.x + 0.24,
        minY: p.y + 1.42,
        maxY: p.y + 1.84,
        minZ: p.z - 0.24,
        maxZ: p.z + 0.24,
      },
      bodyBox: {
        minX: p.x - 0.36,
        maxX: p.x + 0.36,
        minY: p.y + 0.05,
        maxY: p.y + 1.44,
        minZ: p.z - 0.36,
        maxZ: p.z + 0.36,
      },
    };
  }

  dispose(): void {
    this.scene.remove(this.root);
  }
}
