import { beforeEach, describe, expect, it } from 'vitest';
import { Session } from '../src/net/Session';
import type { SimEvent } from '../src/sim/events';
import { config } from './helpers';
import { gear, Rig } from './rig';

describe('rooms at 80 ms and 5 % loss', () => {
  let rig: Rig;
  let host: Session;
  let guest: Session;
  beforeEach(() => {
    rig = new Rig(0.08, 0.05);
    host = rig.add('host', true);
    guest = rig.add('guest');
    rig.run(3);
  });

  it('joins and shares the list', () => {
    expect(host.members.map((m) => m.id)).toEqual(['host', 'guest']);
    expect(guest.members).toHaveLength(2);
    expect(guest.hostId).toBe('host');
  });
  it('shows everybody close to where they are', () => {
    const m = rig.launch(host);
    rig.run(6);
    expect(guest.match!.actors.size).toBe(m.actors.size);
    let far = 0;
    let all = 0;
    rig.run(4, () => {
      for (const a of m.actors.values()) {
        const g = guest.match!.actors.get(a.id);
        if (g && a.alive && g.alive && a.id !== 'guest') {
          all++;
          // 80 ms on the way plus the buffer, at a sprint
          if (Math.hypot(a.x - g.x, a.z - g.z) > 3) far++;
        }
      }
    });
    // Only a fresh spawn may be further off, for a moment
    expect(far / all).toBeLessThan(0.02);
  });
  it('lets a guest throw, heal and call a streak', () => {
    const m = rig.launch(host);
    rig.run(5);
    const me = m.actors.get('guest')!;
    const there = guest.match!.actors.get('guest')!;
    // Fresh and safe, so that nobody ends the test early
    m.respawnNow(me);
    me.maxHp = me.hp = 5000;
    rig.run(0.5);
    expect(me.kit?.lethal).toBe(gear.lethal);
    guest.stim();
    guest.throwItem(gear.lethal, [there.x, there.y + 1.6, there.z], [0, 9, 0]);
    // A kind that is not part of the class is refused
    guest.throwItem('smoke', [there.x, there.y + 1.6, there.z], [0, 9, 0]);
    me.bank[0] = 1;
    guest.call(gear.streaks[0], [there.x, there.y, there.z], 0);
    rig.run(1);
    expect(me.tacticals).toBe(0);
    expect(me.grenades).toBe(0);
    expect(me.bank[0]).toBe(0);
    rig.run(1);
    expect(guest.match!.arsenal.sweeps).toHaveLength(1);
    expect(there.bank).toEqual(me.bank);
    expect(there.tacticals).toBe(0);
  });
  it('shows a guest the weapon box and what the horde is up to', () => {
    rig = new Rig(0.08, 0.05, config('zombies', 'yard', { bots: 0 }));
    host = rig.add('host', true);
    guest = rig.add('guest');
    rig.run(3);
    const m = rig.launch(host);
    rig.run(4);
    const me = m.actors.get('guest')!;
    me.maxHp = me.hp = 1e6;
    const s = m.world.def.zombieStations.find((x) => x.kind === 'arsenal')!;
    const there = guest.match!.actors.get('guest')!;
    // The host has to believe the place: put both there
    [me.x, me.y, me.z] = [there.x, there.y, there.z] = [s.x, s.y, s.z];
    me.points = 2000;
    const press = () => {
      rig.all[1].update(1 / 60, true);
      for (let i = 0; i < 12; i++) {
        for (const x of rig.all) {
          if (x.isHost && x.match) x.match.tick(1 / 60);
          x.update(1 / 60, x === guest);
        }
        rig.hub.advance(1 / 60);
      }
      rig.run(0.3);
    };
    const doing = new Set<string>();
    press();
    expect(guest.match!.state.box).toMatchObject({ by: 'guest', w: m.state.box!.w });
    rig.run(3, () => guest.match!.actors.forEach((a) => a.doing && doing.add(a.doing)));
    const w = m.state.box!.w;
    const got: SimEvent[] = [];
    guest.onEvent = (e) => got.push(e);
    press();
    expect(got.find((e) => e.t === 'grant' && e.what === 'weapon')).toMatchObject({ id: 'guest', weapon: w });
    expect(guest.match!.state.box).toBeUndefined();
    expect(doing.has('rise') || doing.has('swing')).toBe(true);
  });
  it('sells to a guest, tells everybody, and lets the next host go on', () => {
    rig = new Rig(0.08, 0.05, config('zombies', 'yard', { bots: 0 }));
    host = rig.add('host', true);
    guest = rig.add('guest');
    rig.run(3);
    const m = rig.launch(host);
    rig.run(4);
    const me = m.actors.get('guest')!;
    const there = () => guest.match!.actors.get('guest')!;
    for (const p of m.people()) p.maxHp = p.hp = 1e6;
    // A break that does not end while we shop
    const mode = m.mode as unknown as { queue: string[]; paid: number; rest: number };
    mode.queue = [];
    for (const b of [...m.horde.brains.values()]) m.kill(b.a, null, 'blast', false, [0, 1, 0]);
    rig.run(1);
    expect(guest.match!.state.market).toBe(true);
    me.points = 1e6;
    for (const w of ['power', 'perk_plates', 'overclock', 'gun_karst', 'nonsense', '__proto__']) guest.buy(w as 'power');
    // Whatever else somebody sends
    for (const w of [null, 7, {}, 'x'.repeat(5000)]) guest.buy(w as never);
    rig.run(1.5);
    expect(me.wares).toMatchObject({ power: 1, perk_plates: 1 });
    expect(there().wares).toEqual(me.wares);
    expect(there().guns).toEqual(me.guns);
    expect([...there().gunWares]).toEqual([...me.gunWares]);
    expect(there().maxHp).toBe(me.maxHp);
    // Not a hundred at once
    const had = me.wares.power!;
    for (let i = 0; i < 100; i++) guest.buy('power');
    rig.run(0.5);
    expect(me.wares.power! - had).toBeLessThan(12);
    expect(me.wares.power!).toBeGreaterThan(had);
    guest.next(true);
    rig.run(0.5);
    expect(m.state.ready).toEqual(['guest']);
    rig.run(0.5);
    const own = { ...me.wares };
    rig.hub.leave('host');
    rig.all = rig.all.filter((s) => s !== host);
    rig.run(12);
    expect(guest.isHost).toBe(true);
    expect(there().wares).toEqual(own);
    expect(guest.match!.mode.id).toBe('zombies');
  });
  it('tells a guest which elites and bosses there are, and what is left of their shields', () => {
    rig = new Rig(0.08, 0.05, config('zombies', 'yard', { bots: 0 }));
    host = rig.add('host', true);
    guest = rig.add('guest');
    rig.run(3);
    const m = rig.launch(host);
    rig.run(5);
    for (const p of m.people()) p.maxHp = p.hp = 1e6;
    const s = m.horde.spawn(m, 'shield', 8, ['burning', 'healer'])!;
    const b = m.horde.spawn(m, 'boss', 20, ['armoured'], 3)!;
    rig.run(1.5);
    const there = guest.match!.actors;
    expect(there.get(s.id)).toMatchObject({ zombie: 'shield', traits: ['burning', 'healer'], guard: 1 });
    expect(there.get(b.id)).toMatchObject({ zombie: 'boss', boss: 3, traits: ['armoured'], plate: 1 });
    const from = m.actors.get('host')!;
    [from.x, from.y, from.z] = [s.x - Math.sin(s.yaw) * 3, s.y, s.z - Math.cos(s.yaw) * 3];
    m.hurt(s, from, 60, false, 'argon', [s.x, s.y + 1.2, s.z]);
    m.hurt(b, null, 60, false, 'argon', [b.x, b.y + 1.2, b.z]);
    rig.run(0.6);
    expect(s.guard).toBeLessThan(1);
    expect(there.get(s.id)!.guard).toBeCloseTo(s.guard, 1);
    expect(there.get(b.id)!.plate).toBeCloseTo(b.plate, 1);
    // Whoever is there sees the poses too, up to the last one of the list
    m.horde.brains.get(b.id)!.act = 'grasp';
    m.horde.brains.get(b.id)!.actT = 1;
    b.doing = 'grasp';
    rig.run(0.5);
    expect(there.get(b.id)!.doing).toBe('grasp');
  });
  it('lets a guest hit what the guest sees', () => {
    const m = rig.launch(host);
    rig.run(5);
    const me = m.actors.get('guest')!;
    const foe = [...m.actors.values()].find((a) => a.team !== me.team && m.bots.has(a.id))!;
    let t = 0;
    let shots = 0;
    const hold = () => {
      t += 1 / 60;
      me.alive = true;
      me.x = 0;
      me.z = 0;
      me.y = 30;
      me.hp = me.maxHp;
      me.shield = 0;
      foe.alive = true;
      foe.shield = 0;
      // Runs sideways at 6 m/s, high above the map with nothing in between
      foe.x = Math.sin(t * 1.5) * 4;
      foe.y = 30;
      foe.z = -10;
      foe.vx = foe.vy = foe.vz = 0;
    };
    rig.run(1, hold);
    const before = me.hits;
    rig.run(3, () => {
      hold();
      const own = guest.match!.actors.get('guest')!;
      const f = guest.match!.actors.get(foe.id)!;
      Object.assign(own, { x: 0, y: 30, z: 0, weapon: 'argon', alive: true });
      if (Math.floor(t * 8) <= shots) return;
      shots = Math.floor(t * 8);
      foe.hp = foe.maxHp;
      const o: [number, number, number] = [0, 31.6, 0];
      const d = [f.x, f.y + 1.1 - 31.6, f.z];
      const l = Math.hypot(...d);
      own.yaw = Math.atan2(-d[0], -d[2]);
      own.pitch = Math.asin(d[1] / l);
      guest.fire(o, [[d[0] / l, d[1] / l, d[2] / l]], 'argon');
    });
    expect(me.hits - before).toBeGreaterThan(12);
  });
  it('believes a guest at full pace and shows the way in between', () => {
    const m = rig.launch(host);
    rig.run(5);
    const me = m.actors.get('guest')!;
    const own = guest.match!.actors.get('guest')!;
    // Held there until the reports from the old place are through
    rig.run(0.4, () => {
      me.alive = own.alive = true;
      [me.x, me.y, me.z] = [own.x, own.y, own.z] = [-30, 30, 0];
    });
    let back = 0;
    guest.onPlace = () => back++;
    let i = 0;
    let still = 0;
    let was = me.x;
    rig.run(1.7, () => {
      me.alive = own.alive = true;
      me.hp = me.maxHp;
      own.vx = 33;
      own.x += 33 / 60;
      if (++i > 30 && Math.abs(me.x - was) < 0.1) still++;
      was = me.x;
    });
    expect(back).toBe(0);
    expect(me.x).toBeGreaterThan(10);
    expect(still).toBeLessThan(8);
  });
  it('ignores impossible jumps and shots from elsewhere', () => {
    const m = rig.launch(host);
    rig.run(5);
    const a = m.actors.get('guest')!;
    a.alive = true;
    const at = { x: a.x, z: a.z };
    guest.transport.send(
      'host',
      { t: 'in', i: { p: [at.x + 25, a.y, at.z], v: [0, 0, 0], y: 0, x: 0, f: 1, s: 0, w: 0, h: 1.78, use: false } } as never,
      true
    );
    rig.hub.advance(0.3);
    expect(Math.hypot(a.x - at.x, a.z - at.z)).toBeLessThan(3);
    const fired = a.shots;
    guest.transport.send('host', { t: 'fire', o: [a.x + 20, a.y, a.z], d: [[0, 0, -1]], w: 'argon', when: m.clock } as never, true);
    rig.hub.advance(0.3);
    expect(a.shots).toBe(fired);
  });
  it('survives rubbish', () => {
    rig.launch(host);
    rig.run(4);
    for (const bad of [null, 5, {}, { t: 'in' }, { t: 'fire', o: 'x', d: 4 }, { t: 'join' }, { t: 'nade', p: [NaN, 0, 0], v: [] }])
      guest.transport.send('host', bad as never, true);
    rig.run(1);
    expect(host.live).toBe(true);
    expect(host.match!.actors.size).toBeGreaterThan(5);
  });
  it('waits for a host that is busy with building the map', () => {
    const m = rig.launch(host);
    rig.run(0.5);
    // Nothing comes from the host for eight seconds, as if its page stood still
    const busy = rig.all;
    rig.all = busy.filter((s) => s !== host);
    rig.run(8);
    rig.all = busy;
    rig.run(3);
    expect(guest.isHost).toBe(false);
    expect(guest.hostId).toBe('host');
    expect(guest.match!.actors.size).toBe(m.actors.size);
  });
  it('stays with its host while its own map takes very long to build', async () => {
    // The page of the third one builds for 25 seconds, and hears the host all the time
    let ready: () => void = () => undefined;
    const third = rig.add('third');
    const go = third.onStart!;
    third.onStart = (sync) => new Promise<void>((done) => (ready = () => (void go(sync), done())));
    rig.run(3);
    const m = rig.launch(host);
    rig.run(25);
    expect(third.isHost).toBe(false);
    ready();
    await new Promise((done) => setTimeout(done));
    rig.run(4);
    expect(third.isHost).toBe(false);
    expect(third.hostId).toBe('host');
    expect(third.match!.actors.size).toBe(m.actors.size);
  }, 20_000);
  it('brings two hosts of one room together again', () => {
    const third = rig.add('third');
    rig.run(3);
    const m = rig.launch(host);
    rig.run(5);
    // The third one hears nothing for 20 seconds, everybody else goes on
    const all = rig.all;
    rig.hub.cut('third', true);
    rig.run(20);
    rig.hub.cut('third', false);
    rig.run(12);
    expect(all.filter((s) => s.isHost).map((s) => s.id)).toEqual(['host']);
    expect(third.hostId).toBe('host');
    expect(third.match!.actors.size).toBe(m.actors.size);
  }, 30_000);
  it('counts every short press of the use key', () => {
    const m = rig.launch(host);
    rig.run(4);
    let seen = 0;
    const use = m.use.bind(m);
    let was = false;
    m.use = (a, down, dt) => {
      if (a.id === 'guest') {
        if (down && !was) seen++;
        was = down;
        a.alive = true;
      }
      use(a, down, dt);
    };
    // Down for one picture of 60, then up for ten
    for (let i = 0; i < 20; i++) {
      rig.using = 'guest';
      rig.run(1 / 60);
      rig.using = '';
      rig.run(10 / 60);
    }
    rig.run(1);
    expect(seen).toBe(20);
  });
  it('hands the match to a guest when the host disappears', () => {
    const third = rig.add('third');
    rig.run(3);
    rig.launch(host);
    rig.run(5);
    const score = [...guest.match!.state.teams];
    rig.all = rig.all.filter((s) => s !== host);
    rig.hub.leave('host');
    rig.run(12);
    expect(guest.isHost).toBe(true);
    expect(third.hostId).toBe('guest');
    expect(guest.match!.state.teams[0]).toBeGreaterThanOrEqual(score[0]);
    const clock = guest.match!.clock;
    rig.run(2);
    expect(guest.match!.clock).toBeGreaterThan(clock + 1.5);
    expect(third.match!.actors.size).toBe(guest.match!.actors.size);
  }, 20_000);
  it('lets a player come back into the running match', () => {
    const m = rig.launch(host);
    rig.run(4);
    m.actors.get('guest')!.kills = 5;
    rig.all = [host];
    rig.hub.leave('guest');
    rig.run(9);
    expect(host.members.find((x) => x.id === 'guest')?.away).toBe(true);
    const again = rig.add('guest');
    rig.run(4);
    expect(again.live).toBe(true);
    expect(m.actors.get('guest')!.kills).toBe(5);
  }, 20_000);
  it('tells a player who reloads the page where the own figure stands', () => {
    const m = rig.launch(host);
    rig.run(4);
    // Gone and back before the host has noticed anything: there is no new spawn to hear of
    rig.all = [host];
    rig.hub.leave('guest');
    rig.run(1);
    const again = rig.add('guest');
    const heard: string[] = [];
    again.onEvent = (e) => void (e.t === 'spawn' && heard.push(e.id));
    const a = m.actors.get('guest')!;
    a.maxHp = a.hp = 5000;
    rig.run(4);
    expect(heard).not.toContain('guest');
    expect(again.standing).not.toBeNull();
    expect(Math.hypot(again.standing!.p[0] - a.x, again.standing!.p[2] - a.z)).toBeLessThan(1.5);
  }, 20_000);
  it('waits for people who sat in the room for a while', () => {
    rig.run(20);
    rig.launch(host);
    rig.run(3);
    expect(host.members.some((x) => x.away)).toBe(false);
  });
  it('lets in somebody who heard of the room before asking', () => {
    const late = new Session(rig.hub.join('late'), false, 'late', gear, config('tdm', 'yard'));
    host.setReady(true);
    rig.hub.advance(0.3);
    expect(late.hostId).toBe('host');
    rig.all.push(late);
    rig.run(3);
    expect(host.members.map((m) => m.id)).toContain('late');
  });
  it('refuses a fifth player', () => {
    rig.add('c');
    rig.add('d');
    rig.run(3);
    const e = rig.add('e');
    rig.run(3);
    expect(e.error).toBe('full');
  });
});

it('keeps four players together for ten minutes at 100 ms and 2 % loss', () => {
  const rig = new Rig(0.1, 0.02, config('ffa', 'yard', { bots: 4 }));
  const host = rig.add('a', true);
  const guests = ['b', 'c', 'd'].map((id) => rig.add(id));
  rig.run(3);
  const m = rig.launch(host);
  let far = 0;
  let all = 0;
  let i = 0;
  rig.run(600, () => {
    if (m.over) {
      // Next round on the same map
      m.over = false;
      m.state.phase = 'live';
      m.state.timeLeft = 600;
      for (const a of m.actors.values()) a.score = 0;
    }
    if (++i % 30 || i < 600) return;
    for (const g of guests)
      for (const a of m.actors.values()) {
        const o = g.match!.actors.get(a.id);
        expect(o, a.id).toBeDefined();
        if (!m.bots.has(a.id) || !a.alive || !o!.alive) continue;
        all++;
        if (Math.hypot(a.x - o!.x, a.z - o!.z) > 3.5) far++;
      }
  });
  rig.run(1);
  expect(host.members.filter((x) => !x.away)).toHaveLength(4);
  expect(far / all).toBeLessThan(0.02);
  for (const g of guests)
    for (const a of m.actors.values()) expect(Math.abs(g.match!.actors.get(a.id)!.kills - a.kills)).toBeLessThanOrEqual(1);
}, 60_000);
