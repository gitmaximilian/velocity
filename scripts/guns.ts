/**
 * Renders the side view of every gun and knife in every skin with its own model: `npm run guns`. The interface also uses them as
 * silhouettes. Names behind it, as in `npm run guns -- argon`, make only those.
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

mkdirSync('public/guns', { recursive: true });
const server = await createServer({ server: { port: 5198, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.addInitScript('globalThis.__name = (f) => f');
await page.goto('http://127.0.0.1:5198/');
await page.waitForFunction(() => 'velocity' in window);
const pictures = await page.evaluate(async (only: string[]) => {
  const load = (p: string) => import(/* @vite-ignore */ p);
  const app = (window as unknown as { velocity: any }).velocity;
  app.tick = () => {};
  const { buildWeapon, disposeModel } = await load('/src/view/WeaponModel.ts');
  const { bowBend } = await load('/src/view/bowHands.ts');
  const { KNIVES, buildKnife } = await load('/src/view/Knife.ts');
  const { skinCount } = await load('/src/view/GunSkins.ts');
  // Skins that move are caught at a good moment
  const { life } = await load('/src/view/SkinLife.ts');
  life.uLifeT.value = 3;
  life.uStreak.value = 0.62;
  const { KNIFE_SKINS } = await load('/src/view/KnifeFinish.ts');
  const { WEAPON_ORDER, defaultAttachments } = await load('/src/weapons/WeaponDefs.ts');
  const { WONDER_IDS } = await load('/src/weapons/WonderDefs.ts');
  const THREE = await load('/node_modules/.vite/deps/three.js').catch(() => load('/@id/three'));
  const W = 640;
  const H = 240;
  const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.setPixelRatio(2);
  gl.setSize(W, H, false);
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.setClearColor(0, 0);
  const out: Record<string, string> = {};
  const models: [string, () => any][] = [
    ...[...WEAPON_ORDER, ...WONDER_IDS].flatMap((id: any) =>
      Array.from({ length: skinCount(id) + 1 }, (_, k) => [k ? `${id}-${k}` : id, () => buildWeapon(id, defaultAttachments(id), k).group])
    ),
    // The bow lies on its side, the pictures are twice as wide as high
    [
      'nocturne',
      () => {
        const g = new THREE.Group();
        const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.7);
        const m = buildWeapon('nocturne', defaultAttachments('nocturne'), 0, false, {
          grip: 'longdraw',
          limbs: 'homecoming',
          tip: 'briar',
        });
        // Without an arrow, only the string from end to end
        m.mag.visible = false;
        bowBend(m, new THREE.Object3D(), 0);
        // Half from behind, so that the limbs show how wide they are
        m.group.rotation.set(Math.PI / 2, 0, 0).setFromQuaternion(m.group.quaternion.multiply(turn));
        return g.add(m.group);
      },
    ],
    ...KNIVES.flatMap((_: string, i: number) => KNIFE_SKINS.map((__: any, k: number) => [`knife${i}-${k}`, () => buildKnife(i, k).group])),
  ];
  for (const [id, build] of models) {
    if (only.length && !only.includes(id)) continue;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xf2f7ff, 0x5d6b78, 2.6));
    const sun = new THREE.DirectionalLight(0xffffff, 2.8);
    sun.position.set(3, 4, -1.5);
    scene.add(sun);
    const g = build();
    scene.add(g);
    g.updateMatrixWorld(true);
    const b = new THREE.Box3();
    g.traverseVisible((o: any) => o.isMesh && b.expandByObject(o, true));
    const c = b.getCenter(new THREE.Vector3());
    const s = b.getSize(new THREE.Vector3());
    // Same margin on both sides, whatever the length of the gun
    const h = Math.max(s.y * 1.08, (s.z * 1.04 * H) / W) / 2;
    const cam = new THREE.OrthographicCamera((-h * W) / H, (h * W) / H, h, -h, 0.01, 20);
    cam.position.set(c.x + 5, c.y, c.z);
    cam.lookAt(c);
    gl.render(scene, cam);
    const k = document.createElement('canvas');
    k.width = W;
    k.height = H;
    const x = k.getContext('2d')!;
    x.imageSmoothingQuality = 'high';
    x.drawImage(gl.domElement, 0, 0, W, H);
    out[id] = k.toDataURL('image/webp', 0.82);
    disposeModel(g);
  }
  return out;
}, process.argv.slice(2));
for (const [id, url] of Object.entries(pictures)) writeFileSync(`public/guns/${id}.webp`, Buffer.from(url.split(',')[1], 'base64'));
console.log(`${Object.keys(pictures).length} pictures`);
await browser.close();
await server.close();
process.exit(0);
