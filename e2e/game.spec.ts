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
  await page.getByRole('radio', { name: 'Team match' }).click();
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
  ['range', 'range', 'day'],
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
    // The night shift is the first mode, so its class is open
    ['Classes', 'Starting pistol'],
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
  await expect(page.getByText('Assault rifles')).toBeVisible();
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
  await choose('Runner', 'Flip', 'Ember Crust');
  await choose('Support', 'Butterfly', 'Bare Steel');
  await page.reload();
  await show('Support');
  await expect(row).toContainText('Butterfly');
  await expect(row.locator('img')).toHaveAttribute('src', /knife2-8/);
  await show('Runner');
  await expect(row).toContainText('Flip');
  await expect(row.locator('img')).toHaveAttribute('src', /knife1-2/);

  await page.evaluate(() => window.velocity.start({ mode: 'tdm', mapId: 'yard', time: 'day', difficulty: 'recruit', bots: 1, seed: 3 }));
  await live(page);
  // The map in the corner is drawn with every picture, it used to run at 20 a second
  const drawn = await page.evaluate(async () => {
    const { hud } = window.velocity.play_;
    let maps = 0;
    const draw = hud.drawRadar;
    hud.drawRadar = (...v: unknown[]) => (maps++, draw.apply(hud, v));
    let pictures = 0;
    while (pictures < 20) await new Promise((r) => requestAnimationFrame(() => r(pictures++)));
    hud.drawRadar = draw;
    return maps;
  });
  expect(drawn).toBeGreaterThanOrEqual(18);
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

/**
 * Chrome's rules for capturing the mouse, without depending on the window the test runs in: a click or key within the
 * last five seconds, and not right after Escape. With `framed` nobody gets it.
 */
async function strictMouse(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let held: Element | null = null;
    let gesture = -1e9;
    let escape = -1e9;
    const hold = (e: Element | null) => {
      held = e;
      document.dispatchEvent(new Event('pointerlockchange'));
    };
    const w = Object.assign(window as any, {
      framed: false,
      /** What Chrome does with Escape while the mouse is captured. The key itself may or may not arrive. */
      browserEscape: (arrives: boolean) => {
        escape = performance.now();
        hold(null);
        if (arrives) dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      },
    });
    const active = () => performance.now() - gesture < 5000;
    addEventListener('pointerdown', () => (gesture = performance.now()), true);
    addEventListener('keydown', (e) => e.code !== 'Escape' && (gesture = performance.now()), true);
    Object.defineProperty(navigator, 'userActivation', { value: Object.defineProperty({}, 'isActive', { get: active }) });
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => held });
    Document.prototype.exitPointerLock = () => void (held && hold(null));
    Element.prototype.requestPointerLock = async function (this: Element) {
      await new Promise((r) => setTimeout(r, 5));
      if (w.framed || !active() || performance.now() - escape < 1250) throw new DOMException('refused', 'NotAllowedError');
      hold(this);
    };
  });
}
const start = (page: Page) =>
  page.evaluate(() => window.velocity.start({ mapId: 'yard', mode: 'tdm', difficulty: 'recruit', bots: 1, time: 'day', seed: 3 }));
const mouse = (page: Page) =>
  page.evaluate(() => {
    const { input, play_ } = window.velocity;
    return { locked: input.pointerLocked as boolean, free: input.free as boolean, mag: play_.guns.slot.mag as number };
  });

test('a match that starts without a click takes the mouse with the first one', async ({ page }) => {
  await strictMouse(page);
  const errors = await open(page);
  await start(page);
  await live(page);
  const hint = page.getByText('Click to capture the mouse');
  await expect(hint).toBeVisible();
  // Asking again on its own must not end in the plain mouse, which stops at the edge of the screen
  await page.waitForTimeout(3500);
  await expect(hint).toBeVisible();
  const before = await mouse(page);
  expect(before).toMatchObject({ locked: false, free: false });
  await page.mouse.move(550, 200);
  await page.mouse.down();
  await expect(hint).toBeHidden();
  await page.waitForTimeout(300);
  await page.mouse.up();
  expect(await mouse(page)).toEqual({ locked: true, free: false, mag: before.mag });
  await page.mouse.down();
  await expect.poll(async () => (await mouse(page)).mag).toBeLessThan(before.mag);
  await page.mouse.up();
  expect(errors).toEqual([]);
});

test('Escape opens the pause menu and the settings without a captured mouse', async ({ page }) => {
  await strictMouse(page);
  const errors = await open(page);
  const menu = page.getByRole('button', { name: 'Keep playing' });
  const settings = page.getByText('Mouse sensitivity');
  const escape = async () => {
    // Two presses in a row count as one, like the one that releases the mouse
    await page.waitForTimeout(350);
    await page.keyboard.press('Escape');
  };
  await start(page);
  // Still counting down
  expect(await page.evaluate(() => window.velocity.play_.match.state.phase)).toBe('countdown');
  await escape();
  await expect(menu).toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).last().click();
  await expect(settings).toBeVisible();
  // Choosing a key: Escape stops that and nothing else
  await page.locator('.over .bind').first().click();
  await escape();
  await expect(settings).toBeVisible();
  await escape();
  await expect(settings).toBeHidden();
  await expect(menu).toBeVisible();
  await escape();
  await expect(menu).toBeHidden();
  await live(page);
  // Out of the match, waiting for the next life
  await page.evaluate(() => {
    const { match, me } = window.velocity.play_;
    match.kill(me, null, 'fall', false, [0, 0, 0]);
  });
  await escape();
  await expect(menu).toBeVisible();
  expect(errors).toEqual([]);
});

test('Escape that releases the mouse opens the pause menu once, and playing on gets the mouse back', async ({ page }) => {
  await strictMouse(page);
  await open(page);
  await page.getByRole('radio', { name: 'Team match' }).click();
  await page.getByRole('radio', { name: 'Yard' }).click();
  await page.getByRole('button', { name: 'Play' }).last().click();
  await live(page);
  const menu = page.getByRole('button', { name: 'Keep playing' });
  for (const arrives of [true, false]) {
    await expect.poll(async () => (await mouse(page)).locked).toBe(true);
    await page.evaluate((a) => (window as any).browserEscape(a), arrives);
    await page.waitForTimeout(200);
    await expect(menu).toBeVisible();
    // Too early for the browser, so a quiet second try has to get it
    await menu.click();
    await expect.poll(() => mouse(page)).toMatchObject({ locked: true, free: false });
    await expect(page.getByText('Click to capture the mouse')).toBeHidden();
  }
});

test('inside a frame the plain mouse plays, until a click gets it after all', async ({ page }) => {
  await strictMouse(page);
  await open(page);
  await page.evaluate(() => ((window as any).framed = true));
  await start(page);
  await live(page);
  await page.mouse.click(550, 200);
  await expect.poll(async () => (await mouse(page)).free).toBe(true);
  await expect(page.getByText('Click to capture the mouse')).toBeHidden();
  const { mag } = await mouse(page);
  await page.mouse.down();
  await expect.poll(async () => (await mouse(page)).mag).toBeLessThan(mag);
  await page.mouse.up();
  await page.evaluate(() => ((window as any).framed = false));
  await page.mouse.click(550, 200);
  await expect.poll(() => mouse(page)).toMatchObject({ locked: true, free: false });
});

test('the market opens, sells and closes, and the mouse is captured again', async ({ page }) => {
  await strictMouse(page);
  const errors = await open(page);
  // New players find the night shift first
  await expect(page.getByRole('radio', { name: 'Night shift' })).toBeChecked();
  await page.getByRole('button', { name: 'Play' }).last().click();
  await live(page);
  // Loading may take longer than the browser remembers the click on "Play"
  await page.mouse.click(550, 200);
  await expect.poll(async () => (await mouse(page)).locked).toBe(true);
  await page.evaluate(() => {
    const { match, me } = window.velocity.play_;
    match.mode.update = () => {
      match.state.market = true;
      match.state.waitNext = 12;
    };
    me.points = 9000;
  });
  const market = page.getByRole('dialog', { name: 'Market' });
  const pause = page.getByRole('button', { name: 'Keep playing' });
  const back = async () => {
    await expect(market).toBeHidden();
    await expect.poll(() => mouse(page)).toMatchObject({ locked: true, free: false });
    await expect(pause).toBeHidden();
  };
  const points = () => page.evaluate(() => window.velocity.play_.me.points as number);
  const walk = () => page.evaluate(() => window.velocity.play_.player.position.toArray() as number[]);

  await expect.poll(() => page.evaluate(() => window.velocity.play_.canShop)).toBe(true);
  await page.keyboard.press('KeyB');
  await expect(market).toBeVisible();
  expect((await mouse(page)).locked).toBe(false);
  await expect(pause).toBeHidden();
  // One click buys one level, and no shot is fired by it
  const { mag } = await mouse(page);
  await page.keyboard.press('Digit3');
  await market
    .getByRole('button', { name: /^Plate vest/ })
    .first()
    .click();
  await expect.poll(points).toBeLessThan(9000);
  await expect.poll(() => page.evaluate(() => window.velocity.play_.me.wares.perk_plates)).toBe(1);
  // Walking goes on
  const a = await walk();
  await key(page, 'KeyS', 500);
  const b = await walk();
  expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeGreaterThan(0.5);
  expect((await mouse(page)).mag).toBe(mag);
  // Holding a key buys several
  await page.keyboard.press('Digit4');
  await page.keyboard.press('ArrowDown');
  await key(page, 'Enter', 900);
  expect(await page.evaluate(() => window.velocity.play_.me.wares.power)).toBeGreaterThan(1);
  await page.keyboard.press('KeyB');
  await back();

  // Escape closes it as well, and only it
  await page.keyboard.press('KeyB');
  await expect(market).toBeVisible();
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await back();

  // A hit closes it for whoever wants that
  const hit = () =>
    page.evaluate(() => {
      const { match, me } = window.velocity.play_;
      match.emit({ t: 'hurt', id: me.id, by: 'z', dmg: 5, at: [me.x, me.y, me.z], from: [me.x + 1, me.y, me.z], head: false });
    });
  await page.keyboard.press('KeyB');
  await expect(market).toBeVisible();
  await hit();
  await back();
  await page.evaluate(() => (window.velocity.settings.marketShut = false));
  await page.keyboard.press('KeyB');
  await expect(market).toBeVisible();
  await hit();
  await page.waitForTimeout(300);
  await expect(market).toBeVisible();
  expect(errors).toEqual([]);
});

test('a night shift played alone goes on in the round it was left in', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() =>
    window.velocity.start({ mode: 'zombies', mapId: 'gemeindebau', time: 'night', difficulty: 'mercenary', bots: 0, seed: 3 })
  );
  await live(page);
  await page.evaluate(() => {
    const { match, me } = window.velocity.play_;
    me.points = 4321;
    me.wares.power = 3;
    match.mode.round(match, 7);
  });
  await expect.poll(() => page.evaluate(() => window.velocity.savedOn('gemeindebau')?.round)).toBe(7);
  await page.evaluate(() => window.velocity.quit());
  await page.getByRole('button', { name: /^Continue round 7/ }).click();
  await live(page);
  await expect.poll(() => page.evaluate(() => window.velocity.play_.match.state.round)).toBe(7);
  const me = await page.evaluate(() => {
    const { points, wares } = window.velocity.play_.me;
    return { points, power: wares.power };
  });
  expect(me.points).toBeGreaterThanOrEqual(4321);
  expect(me.power).toBe(3);
  // A run that is over is paid once and cannot be continued
  await page.evaluate(() => window.velocity.play_.match.finish(null, false));
  await expect(page.getByRole('heading', { name: 'Round 7' })).toBeVisible({ timeout: 15_000 });
  const book = await page.evaluate(() => window.velocity.book);
  expect(book.scrap).toBeGreaterThan(0);
  expect(book.runs).toEqual({});
  expect(errors).toEqual([]);
});
