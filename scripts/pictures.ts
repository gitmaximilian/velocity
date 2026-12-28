/** Renders the map pictures and app icons with the game itself: `npm run pictures`. */
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const SHOTS: Record<string, { at: [number, number, number]; to: [number, number, number]; time: string }> = JSON.parse(
  readFileSync('scripts/pictures.json', 'utf8')
);
mkdirSync('public/maps', { recursive: true });
const server = await createServer({ server: { port: 5199, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.goto('http://127.0.0.1:5199/');
await page.waitForFunction(() => 'velocity' in window);
await page.waitForTimeout(1200);
for (const [id, s] of Object.entries(SHOTS)) {
  const url = await page.evaluate(
    async ([id, s]) => {
      const app = (window as unknown as { velocity: any }).velocity;
      const { getMap } = await import(/* @vite-ignore */ '/src/maps/index.ts' as string);
      app.tick = () => {};
      const st = app.stage;
      st.load(getMap(id), s.time);
      st.camera.clearViewOffset();
      st.camera.fov = 48;
      st.camera.updateProjectionMatrix();
      st.camera.position.set(...s.at);
      st.camera.lookAt(...s.to);
      await st.warm();
      for (let i = 0; i < 12; i++) {
        st.draw(1 / 60);
        await new Promise((r) => requestAnimationFrame(r));
      }
      st.draw(1 / 60);
      const c = document.createElement('canvas');
      c.width = 640;
      c.height = 360;
      c.getContext('2d')!.drawImage(st.renderer.gl.domElement, 0, 0, 640, 360);
      return c.toDataURL('image/webp', 0.82);
    },
    [id, s] as const
  );
  writeFileSync(`public/maps/${id}.webp`, Buffer.from(url.split(',')[1], 'base64'));
  console.log(id);
}
// Picture for shared links: a real match, the menu type on top
await page.setViewportSize({ width: 1200, height: 630 });
await page.goto('http://127.0.0.1:5199/');
await page.waitForFunction(() => 'velocity' in window);
await page.waitForTimeout(1000);
await page.evaluate(async () => {
  const app = (window as unknown as { velocity: any }).velocity;
  app.input.free = true;
  await app.start({ mapId: 'yard', mode: 'tdm', difficulty: 'veteran', bots: 7, time: 'day', seed: 5 });
  const { wordmark } = await import(/* @vite-ignore */ '/src/ui/Menu.ts' as string);
  await new Promise((r) => setTimeout(r, 2500));
  // The three players of the show, one of them on the other team
  const st = app.stage;
  const { Actor } = await import(/* @vite-ignore */ '/src/sim/Actor.ts' as string);
  const floor = app.play_.me.y;
  const { x, z } = app.play_.me;
  app.tick = () => {};
  st.hands.root.visible = false;
  st.cast.clear();
  const crew = [
    { id: 'b0', team: 0, look: 'rusher', x: x + 0.1, z: z - 0.9, yaw: 0.35, stance: 'sprint', vx: -2, vz: -6 },
    { id: 'b4', team: 0, look: 'flanker', x: x + 1.5, z: z + 0.5, yaw: 0.5, ads: true, weapon: 'karst' },
    { id: 'b2', team: 1, look: 'anchor', x: x + 2.9, z: z - 0.5, yaw: 0.7, weapon: 'trident' },
  ].map((a) => Object.assign(new Actor(a.id, 'bot'), { y: floor, alive: true, sinceShot: 9 }, a));
  st.cast.look = (a: { look: string }) => a.look;
  const all = new Map(crew.map((a) => [a.id, a]));
  st.camera.clearViewOffset();
  st.camera.fov = 38;
  st.camera.updateProjectionMatrix();
  st.camera.position.set(x - 0.6, floor + 1.15, z - 5.6);
  st.camera.lookAt(x + 2.7, floor + 0.86, z);
  for (let i = 0; i < 74; i++) st.cast.update(0.016, all, crew[0], null, st.camera);
  for (let i = 0; i < 20; i++) {
    st.draw(0.001);
    await new Promise(requestAnimationFrame);
  }
  document.getElementById('ui')!.style.opacity = '0';
  const m = document.createElement('div');
  m.style.cssText =
    'position:fixed;inset:0;display:flex;align-items:flex-end;padding:44px 56px;background:linear-gradient(0deg,rgb(20 32 43/.85),transparent 55%);zoom:1';
  const w = wordmark();
  w.style.fontSize = '128px';
  m.append(w);
  document.body.append(m);
  st.draw(0.001);
  await new Promise(requestAnimationFrame);
});
await page.screenshot({ path: 'public/preview.jpg', type: 'jpeg', quality: 84 });
await page.goto('about:blank');
for (const n of [192, 512]) {
  await page.setViewportSize({ width: n, height: n });
  await page.setContent(`<body style="margin:0">${readFileSync('public/icon.svg', 'utf8')}`);
  await page.screenshot({ path: `public/icon-${n}.png` });
}
await browser.close();
await server.close();
