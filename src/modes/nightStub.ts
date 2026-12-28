import { levelIn, offers, type Buyer } from '../core/Offer';
import type { WeaponId } from '../core/types';
import { startOf } from '../core/Workshop';
import type { Actor } from '../sim/Actor';
import type { Match } from '../sim/Match';
import { goodOf, type GoodId, type WareId } from './goods';

/** Stand-in for the market until the rules bring theirs: takes the money and counts the levels, nothing else happens. */
export function sellStub(m: Match, a: Actor, ware: WareId): void {
  const b: Buyer = {
    points: a.points,
    round: m.state.round,
    wares: a.wares,
    gun: a.gunWares.get(a.weapon) ?? {},
    team: (m.state.team ??= {}),
    weapon: a.weapon,
    guns: [a.weapon],
    rebate: startOf(a.kit?.shop).rebate,
    ammo: 1,
    kits: 0,
    armour: 0,
  };
  const o = offers(b).find((x) => x.id === ware);
  if (!o || o.state !== 'ok') {
    m.emit({ t: 'deny', id: a.id, why: o?.state === 'poor' ? 'points' : 'max' });
    return;
  }
  a.points -= o.price;
  const g = goodOf(ware as GoodId);
  let level = 1;
  if (g) {
    level = levelIn(g, b) + 1;
    if (g.gun) a.gunWares.set(a.weapon as WeaponId, { ...b.gun, [g.id]: level });
    else if (g.team) m.state.team = { ...b.team, [g.id]: level };
    else a.wares = { ...a.wares, [g.id]: level };
  }
  m.emit({ t: 'ware', id: a.id, ware, level, cost: o.price });
}
/** Whoever is alone starts the next round at once. */
export function readyStub(m: Match, a: Actor, on: boolean): void {
  const s = m.state;
  s.ready = [...(s.ready ?? []).filter((id) => id !== a.id), ...(on ? [a.id] : [])];
  if (s.waitNext && s.ready.length >= m.people().length) {
    s.waitNext = 0.02;
    s.ready = [];
  }
}
