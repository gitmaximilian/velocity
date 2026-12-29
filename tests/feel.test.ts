import { describe, expect, it } from 'vitest';
import { effectRecipes } from '../src/audio/effects';
import { loudness, peakOf, Sketch } from '../src/audio/Sketch';
import { orders, render } from '../src/audio/Bank';
import { allRecipes } from '../src/audio/recipes';
import { chainRate, Hops, lastRounds, Once, Spree, Stop } from '../src/core/Feel';
import { Rng } from '../src/core/Rng';

describe('feel', () => {
  it('climbs with every kill in a row and has a top', () => {
    const r = Array.from({ length: 12 }, (_, i) => chainRate(i + 1));
    expect(r[0]).toBe(1);
    for (let i = 1; i < 8; i++) expect(r[i]).toBeGreaterThan(r[i - 1]);
    expect(r[11]).toBe(r[7]);
    expect(r[11]).toBeLessThan(3);
    expect(chainRate(0)).toBe(1);
  });
  it('does not stutter through a horde', () => {
    const stop = new Stop();
    let still = 0;
    // Ten kills a second for three seconds
    for (let i = 0; i < 360; i++) {
      if (i % 12 === 0) stop.add(0.04);
      if (stop.tick(1 / 120)) still++;
    }
    expect(still / 120).toBeGreaterThan(0.1);
    expect(still / 120).toBeLessThan(0.3);
    stop.add(0.2, true);
    expect(stop.tick(1 / 120)).toBe(true);
  });
  it('announces the end of a magazine, but not on guns with a few rounds', () => {
    expect(lastRounds(29, 30)).toBe(0);
    expect(lastRounds(6, 30)).toBe(0);
    expect(lastRounds(5, 30)).toBeGreaterThan(0);
    expect(lastRounds(0, 30)).toBe(1);
    expect(lastRounds(0, 5)).toBe(0);
    expect(lastRounds(20, 200)).toBe(0);
  });
  it('hears eight pellets as one hit', () => {
    const once = new Once(30);
    expect(Array.from({ length: 8 }, () => once.ok('body', 100)).filter(Boolean)).toHaveLength(1);
    expect(once.ok('head', 100)).toBe(true);
    expect(once.ok('body', 140)).toBe(true);
  });
  it('grows from the hit to the head to the kill, and never clips', () => {
    const recipes = effectRecipes();
    const power = (key: string) => {
      const r = recipes[key];
      const s = new Sketch(r.sec, new Rng(5));
      r.paint(s, 0);
      const d = s.faded();
      expect(peakOf(d), key).toBeLessThan(0.98);
      return loudness(d);
    };
    const [body, head, kill, crown] = ['hit.body', 'hit.head', 'hit.kill', 'hit.crown'].map(power);
    expect(head).toBeGreaterThan(body);
    expect(kill).toBeGreaterThan(head);
    expect(crown).toBeGreaterThan(kill);
    for (const k of ['hit.note', 'mag.low', 'move.case.hard', 'move.case.soft']) {
      expect(power(k), k).toBeGreaterThan(-40);
      expect(power(k), k).toBeLessThan(body);
    }
  });
  it('counts jumps only while the speed is kept', () => {
    const h = new Hops();
    expect([h.jump(0, 40), h.jump(0.8, 40), h.jump(1.6, 42)]).toEqual([0, 1, 2]);
    expect(h.jump(2.4, 20)).toBe(0);
    expect(h.jump(3.2, 40)).toBe(1);
    expect(h.jump(9, 40)).toBe(0);
  });
  it('climbs with what is bought in one go', () => {
    const s = new Spree();
    expect([s.buy(0), s.buy(0.2), s.buy(0.4), s.buy(5)]).toEqual([1, 2, 3, 1]);
  });
});

describe('sounds painted ahead', () => {
  it('come out the same wherever they are painted, and none is missing', () => {
    const all = allRecipes();
    const list = [...orders(all)];
    expect(new Set(list.map(([k]) => k)).size).toBe(Object.keys(all).length);
    expect(list.length).toBe(Object.values(all).reduce((n, r) => n + Math.min(4, r.takes ?? 1), 0));
    expect(render('ui.click', all['ui.click'], 0)[0]).toEqual(render('ui.click', allRecipes()['ui.click'], 0)[0]);
  });
});
