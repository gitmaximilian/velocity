/** Records a 30 second trailer from live bot matches: `npm run trailer`. Writes docs/trailer.webm. */
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const SHOTS = [
  ['gemeindebau', 'day', 'orbit'],
  ['yard', 'day', 'chase'],
  ['metro', 'day', 'chase'],
  ['skydeck', 'dusk', 'orbit'],
  ['summit', 'dusk', 'chase'],
  ['pier', 'night', 'chase'],
  ['gemeindebau', 'night', 'chase'],
];
const server = await createServer({ server: { port: 5198, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.error(e.message));
// The bundler of tsx wraps functions in a helper that pages do not know
await page.addInitScript('globalThis.__name = (f) => f');
await page.goto('http://127.0.0.1:5198/');
await page.waitForFunction(() => 'velocity' in window);
await page.waitForTimeout(1000);
await page.mouse.click(640, 20);
const data = await page.evaluate(async (shots) => {
  const app = (window as unknown as { velocity: any }).velocity;
  const st = app.stage;
  const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
  app.input.free = true;
  document.getElementById('ui')!.style.opacity = '0';
  const cv = document.createElement('canvas');
  cv.width = 1280;
  cv.height = 720;
  const c = cv.getContext('2d')!;
  let mode = 'orbit';
  let t = 0;
  let fade = 1;
  let title = 0;
  let who: any = null;
  const eye = { x: 0, y: 0, z: 0, set: false };
  const draw = st.draw.bind(st);
  st.draw = (dt: number) => {
    const cam = st.camera;
    t += dt;
    st.hands.root.visible = false;
    const list = [...(app.play_?.match.actors.values() ?? [])].filter((a: any) => a.alive && a.kind === 'bot');
    if (mode === 'chase' && list.length) {
      if (!who?.alive) {
        // Follow whoever is fighting
        who = list.sort((a: any, b: any) => b.shots - a.shots)[0];
        eye.set = false;
      }
      const fx = -Math.sin(who.yaw);
      const fz = -Math.cos(who.yaw);
      let d = 3.4;
      const col = st.world.col;
      while (d > 0.8 && !col.canSee(who.x, who.y + 1.7, who.z, who.x - fx * d - fz * 0.7, who.y + 2, who.z - fz * d + fx * 0.7)) d -= 0.3;
      const to = { x: who.x - fx * d - fz * 0.7, y: who.y + 2, z: who.z - fz * d + fx * 0.7 };
      const k = eye.set ? 1 - Math.exp(-dt * 7) : 1;
      eye.x += (to.x - eye.x) * k;
      eye.y += (to.y - eye.y) * k;
      eye.z += (to.z - eye.z) * k;
      eye.set = true;
      cam.position.set(eye.x, eye.y, eye.z);
      cam.lookAt(who.x + fx * 7, who.y + 1.3, who.z + fz * 7);
      cam.fov = 58;
    } else {
      const p = st.world.def.previewCamera;
      const a = 0.7 + t * 0.09;
      cam.position.set(Math.sin(a) * p.radius * 0.8, p.height * 0.8, Math.cos(a) * p.radius * 0.8);
      cam.lookAt(0, p.lookY, 0);
      cam.fov = 45;
    }
    cam.updateProjectionMatrix();
    draw(dt);
    c.globalAlpha = 1;
    c.drawImage(st.renderer.gl.domElement, 0, 0, 1280, 720);
    if (title > 0) {
      title = Math.min(1, title + dt * 1.6);
      c.fillStyle = `rgb(20 32 43 / ${0.72 * title})`;
      c.fillRect(0, 0, 1280, 720);
      // The name picks up speed
      const word = 'Velocity';
      const size = 190;
      const w = (i: number) => 62 + 63 * Math.min(1, (i / 7) * title * 1.05);
      c.fillStyle = '#f5f7f8';
      c.textBaseline = 'alphabetic';
      c.globalAlpha = title;
      const set = (i: number) => {
        c.font = `italic 900 ${size}px "Archivo Variable"`;
        (c as any).fontStretch =
          w(i) < 70
            ? 'extra-condensed'
            : w(i) < 82
              ? 'condensed'
              : w(i) < 95
                ? 'semi-condensed'
                : w(i) < 108
                  ? 'normal'
                  : w(i) < 119
                    ? 'semi-expanded'
                    : 'expanded';
      };
      const widths = [...word].map((ch, i) => (set(i), c.measureText(ch).width));
      let x = 640 - widths.reduce((a, b) => a + b) / 2;
      [...word].forEach((ch, i) => {
        set(i);
        c.fillText(ch, x, 420);
        x += widths[i];
      });
      c.globalAlpha = 1;
    }
    if (fade > 0) {
      c.fillStyle = `rgb(20 32 43 / ${fade})`;
      c.fillRect(0, 0, 1280, 720);
    }
  };
  const load = async (map: string, time: string) => {
    app.over.loading = () => {};
    await app.start({ mapId: map, mode: 'tdm', difficulty: 'veteran', bots: 7, time, seed: 9 });
    app.play_.match.state.countdown = 0.01;
    // Let the teams meet before the camera rolls
    for (let i = 0; i < 120 * 6; i++) app.play_.match.tick(1 / 120);
    who = null;
  };
  await document.fonts.load('italic 900 100px "Archivo Variable"', 'Velocity');
  const stream = cv.captureStream(60);
  const a = st.audio;
  if (a.ctx) {
    const out = a.ctx.createMediaStreamDestination();
    a.master?.connect(out);
    stream.addTrack(out.stream.getAudioTracks()[0]);
  }
  const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9,opus', videoBitsPerSecond: 6_000_000 });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => parts.push(e.data);
  const ramp = async (to: number, s: number) => {
    const from = fade;
    const t0 = performance.now();
    while (fade !== to) {
      const k = Math.min(1, (performance.now() - t0) / 1000 / s);
      fade = k === 1 ? to : from + (to - from) * k;
      await new Promise(requestAnimationFrame);
    }
  };
  for (const [i, [map, time, how]] of shots.entries()) {
    await load(map, time);
    mode = how;
    await wait(0.4);
    if (i === 0) rec.start();
    else rec.resume();
    await ramp(0, 0.2);
    await wait(i === shots.length - 1 ? 2.6 : 3.4);
    if (i === shots.length - 1) {
      title = 0.01;
      await wait(3.4);
    }
    await ramp(1, 0.2);
    rec.pause();
  }
  await new Promise((r) => {
    rec.onstop = r;
    rec.stop();
  });
  const buf = new Uint8Array(await new Blob(parts).arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode(...buf.subarray(i, i + 32768));
  return btoa(s);
}, SHOTS);
writeFileSync('docs/trailer.webm', Buffer.from(data, 'base64'));
await browser.close();
await server.close();
