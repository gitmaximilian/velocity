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
  const st = app.stage;
  const draw = st.draw.bind(st);
  st.draw = (dt: number) => {
    st.hands.root.visible = false;
    st.camera.fov = 50;
    st.camera.updateProjectionMatrix();
    st.camera.position.set(17, 4.6, 15);
    st.camera.lookAt(-2, 1.6, -3);
    draw(dt);
  };
  document.getElementById('ui')!.style.opacity = '0';
  const m = document.createElement('div');
  m.style.cssText =
    'position:fixed;inset:0;display:flex;align-items:flex-end;padding:44px 56px;background:linear-gradient(0deg,rgb(20 32 43/.85),transparent 55%);zoom:1';
  const w = wordmark();
  w.style.fontSize = '128px';
  m.append(w);
  document.body.append(m);
  await new Promise((r) => setTimeout(r, 7000));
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
