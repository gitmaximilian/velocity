import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    velocity: any;
  }
}
/** Opens the menu and fails the test on any error in the page. */
async function open(page: Page, query = '?debug'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/WebSocket|peerjs|net::/.test(m.text()) && errors.push(m.text()));
  await page.goto(`/${query}`);
  await expect(page.getByRole('radio', { name: 'Team match' })).toBeVisible();
  return errors;
}
const live = (page: Page) => page.waitForFunction(() => window.velocity.play_?.match.state.phase === 'live', null, { timeout: 40_000 });
const key = async (page: Page, code: string, ms: number) => {
  await page.keyboard.down(code);
  await page.waitForTimeout(ms);
  await page.keyboard.up(code);
};

test('plays a team match: run, shoot, pause, leave', async ({ page }) => {
  const errors = await open(page);
  await page.getByRole('radio', { name: 'Yard' }).click();
  await page.getByRole('button', { name: 'Play' }).last().click();
  await live(page);
  await page.waitForFunction(() => window.velocity.input.pointerLocked || window.velocity.input.free, null, { timeout: 8000 });
  const pos = () => page.evaluate(() => window.velocity.play_.player.position.toArray() as number[]);
  const a = await pos();
  await key(page, 'KeyW', 700);
  const b = await pos();
  expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeGreaterThan(1.5);
  await page.mouse.down();
  await page.waitForTimeout(500);
  await page.mouse.up();
  expect(await page.evaluate(() => window.velocity.play_.guns.slot.mag)).toBeLessThan(30);
  await page.evaluate(() => window.velocity.pause());
  await expect(page.getByRole('button', { name: 'Keep playing' })).toBeVisible();
  await page.getByRole('button', { name: 'Leave match' }).click();
  await expect(page.getByRole('radio', { name: 'Team match' })).toBeVisible();
  expect(errors).toEqual([]);
});

for (const [mode, map, time] of [
  ['zombies', 'gemeindebau', 'night'],
  ['parcours', 'skydeck', 'dusk'],
  ['domination', 'metro', 'day'],
  ['gunladder', 'summit', 'dusk'],
  ['tutorial', 'academy', 'day'],
] as const) {
  test(`${mode} on ${map} runs without errors`, async ({ page }) => {
    const errors = await open(page);
    await page.evaluate(
      ([mode, mapId, time]) => window.velocity.start({ mode, mapId, time, difficulty: 'mercenary', bots: 7, seed: 3 }),
      [mode, map, time]
    );
    await live(page);
    await page.waitForTimeout(4000);
    const s = await page.evaluate(() => ({ t: window.velocity.play_.match.clock, calls: window.velocity.stage.renderer.stats.calls }));
    expect(s.t).toBeGreaterThan(1);
    expect(s.calls).toBeGreaterThan(10);
    expect(s.calls).toBeLessThan(200);
    expect(errors).toEqual([]);
  });
}

test('menu works with the keyboard', async ({ page }) => {
  const errors = await open(page);
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus')).toBeVisible();
  for (const [tab, seen] of [
    ['Classes', 'Assault rifles'],
    ['Profile', 'All time'],
    ['Settings', 'Mouse sensitivity'],
  ]) {
    await page.getByRole('button', { name: tab, exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText(seen).first()).toBeVisible();
  }
  await page.evaluate(() => localStorage.clear());
  expect(errors).toEqual([]);
});

test('class editor keeps a changed gun and the FPS counter can be switched on', async ({ page }) => {
  const errors = await open(page);
  await page.getByRole('button', { name: 'Classes', exact: true }).click();
  await page.getByRole('radio', { name: 'Runner' }).click();
  await page.getByRole('radio', { name: 'Hush' }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('velocity.classes.v1')!).classes[1].primary)).toBe('hush');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: 'Video' }).click();
  await page.getByRole('switch', { name: 'FPS counter' }).click();
  await expect(page.locator('.fps')).not.toHaveAttribute('hidden');
  expect(errors).toEqual([]);
});

test('every class keeps its own knife, and a match uses the one of the class in play', async ({ page }) => {
  const errors = await open(page);
  const row = page.locator('.slots [data-k="knife"]');
  const show = async (name: string) => {
    await page.getByRole('button', { name: 'Classes', exact: true }).click();
    await page.getByRole('radio', { name, exact: true }).click();
  };
  const choose = async (name: string, knife: string, finish: string) => {
    await show(name);
    await row.click();
    await page.getByRole('radio', { name: knife, exact: true }).click();
    await page.getByRole('radio', { name: finish, exact: true }).click();
  };
  await choose('Runner', 'Flip', 'Ruby Doppler');
  await choose('Support', 'Butterfly', 'Vanilla');
  await page.reload();
  await show('Support');
  await expect(row).toContainText('Butterfly');
  await expect(row.locator('img')).toHaveAttribute('src', /knife2-8/);
  await show('Runner');
  await expect(row).toContainText('Flip');
  await expect(row.locator('img')).toHaveAttribute('src', /knife1-2/);

  await page.evaluate(() => window.velocity.start({ mode: 'tdm', mapId: 'yard', time: 'day', difficulty: 'recruit', bots: 1, seed: 3 }));
  await live(page);
  const held = () => page.evaluate(() => ({ ...window.velocity.stage.hands.pick, gun: window.velocity.play_.guns.slots[0].id }));
  expect(await held()).toEqual({ kind: 1, skin: 2, gun: 'zip' });
  await page.evaluate(() => window.velocity.play_.guns.drawKnife());
  await expect(page.locator('.hud')).toContainText('Flip');
  // In the middle of a life the new class waits, with its guns and its knife
  await page.evaluate(() => {
    window.velocity.play_.me.shield = 0;
    window.velocity.takeClass(2, true);
  });
  await page.waitForTimeout(300);
  expect(await held()).toEqual({ kind: 1, skin: 2, gun: 'zip' });
  await page.evaluate(() => {
    const { match, me } = window.velocity.play_;
    match.kill(me, null, 'fall', false, [0, -1, 0]);
  });
  await expect.poll(held, { timeout: 15_000 }).toEqual({ kind: 2, skin: 8, gun: 'torrent' });
  await page.evaluate(() => window.velocity.play_.guns.drawKnife());
  await expect(page.locator('.hud')).toContainText('Butterfly');
  expect(errors).toEqual([]);
});

test('editor builds a map that can be played', async ({ page }) => {
  const errors = await open(page);
  await page.getByRole('button', { name: 'Map editor' }).click();
  await expect(page.getByText('Ready to play')).toBeVisible();
  await page.getByRole('radio', { name: 'Block' }).click();
  const box = (await page.locator('.ed-plan canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.34, box.y + box.height * 0.6, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole('button', { name: 'Delete' })).toBeVisible();
  await page.getByRole('button', { name: 'Test' }).click();
  await live(page);
  expect(await page.evaluate(() => window.velocity.play_.match.cfg.mapId)).toBe('custom');
  expect(errors).toEqual([]);
});

test('starts without a connection after the first visit', async ({ page, context }) => {
  // Files for the host only are not served there, and one missing file would undo the whole install
  expect(await (await page.request.get('/sw.js')).text()).not.toContain('"_');
  await open(page);
  await page.evaluate(async () => {
    const r = await navigator.serviceWorker.ready;
    while (!r.active || r.active.state !== 'activated') await new Promise((f) => setTimeout(f, 100));
  });
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Team match' })).toBeVisible();
  await page.evaluate(() => window.velocity.start({ mode: 'tdm', mapId: 'pier', time: 'day', difficulty: 'recruit', bots: 3, seed: 1 }));
  await live(page);
});

test('every grenade and long sound plays while the match keeps its pace', async ({ page }) => {
  const errors = await open(page);
  await page.mouse.click(5, 5);
  await page.evaluate(() => {
    const v = window.velocity;
    v.daily = null;
    v.input.free = true;
    return v.start({ mapId: 'yard', mode: 'tdm', difficulty: 'recruit', bots: 2, time: 'day', seed: 3 });
  });
  await live(page);
  const r = await page.evaluate(async () => {
    const { match: m, me, stage } = window.velocity.play_;
    const wait = (s: number) => new Promise((ok) => setTimeout(ok, s * 1000));
    const state = stage.audio.ctx?.state;
    for (const k of ['frag', 'sticky', 'fire', 'flash', 'smoke']) m.throwItem(me, k, [me.x, me.y + 1.6, me.z], [0, 2, -9]);
    for (const k of ['fire', 'smoke', 'flash', 'stick']) stage.audio.throwable(k, [me.x, me.y, me.z - 4], 2);
    stage.audio.deafen(1);
    stage.audio.deafen(0);
    const c0 = m.clock;
    const t0 = performance.now();
    await wait(6);
    return { state, pace: (m.clock - c0) / ((performance.now() - t0) / 1000), left: m.projectiles.length };
  });
  expect(r.state).toBe('running');
  expect(r.pace).toBeGreaterThan(0.9);
  expect(r.left).toBe(0);
  expect(errors).toEqual([]);
});

test('a match ends properly even if the sound breaks', async ({ page }) => {
  await page.goto('/?debug');
  await expect(page.getByRole('radio', { name: 'Team match' })).toBeVisible();
  await page.evaluate(() => {
    const v = window.velocity;
    v.daily = null;
    v.input.free = true;
    return v.start({ mapId: 'yard', mode: 'tdm', difficulty: 'recruit', bots: 1, time: 'day', seed: 3 });
  });
  await live(page);
  await page.evaluate(() => {
    const { stage, match } = window.velocity.play_;
    stage.audio.motion = () => {
      throw new Error('no sound');
    };
    match.finish(0, false);
  });
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible({ timeout: 8000 });
});
