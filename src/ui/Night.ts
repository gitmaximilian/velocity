import type { Fall } from '../core/NightDesk';
import { loadNight, type NightBook, type Progress, type SavedRun } from '../core/Storage';
import type { MapId } from '../core/types';
import { BRANCH, BRANCHES, branchPrice, PAY, scrapOf, startOf, type Branch, type Shop, type Tally } from '../core/Workshop';
import { fmt, lang, t, tx } from '../i18n';
import type { WareId } from '../modes/goods';
import { gunOf } from '../modes/nightMarket';
import { PAUSE } from '../modes/nightRules';
import { h } from './dom';
import { goodIcon, gunShape, shopIcon } from './icons';
import { cash, levelMark, wareName } from './Market';

export interface Shopper {
  book: { scrap: number; shop: Shop };
  forge(b: Branch): boolean;
}

const locale = (): string => document.documentElement.lang || 'en';
/** "today, 21:14", or the date when it was another day. */
export function when(at: number, now = Date.now()): string {
  const d = new Date(at);
  const time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  const day =
    new Date(now).toDateString() === d.toDateString() ? t('today') : d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
  return `${day}, ${time}`;
}

/** The best of all night shifts on one map. */
export function records(p: Progress, map: MapId): HTMLElement {
  const m = p.maps[map];
  const show = (n: number | undefined, f: (n: number) => string = fmt) => (n ? f(n) : '–');
  return h(
    'dl',
    { class: 'best num', 'aria-label': t('n_records') },
    ...(
      [
        ['n_best_round', show(m?.round)],
        ['n_best_shift', show(m?.shift)],
        ['n_best_points', show(m?.points, cash)],
      ] as const
    ).map(([k, v]) => h('div', null, h('dd', null, v), h('dt', null, t(k))))
  );
}

/** What a level of a branch means for the start of a run, as a number to show. */
export function branchValue(b: Branch, level: number): string {
  const s = startOf({ [b]: level });
  const n = {
    purse: s.points,
    perk: s.perks,
    gun: s.tier,
    rebate: s.rebate * 100,
    pause: PAUSE + s.pause,
    contract: s.contracts,
    luck: Math.min(100, 50 + 12 * s.luck),
    craft: (s.bonus - 1) * 100,
  }[b];
  return fmt(Math.round(n));
}
/** One line on what the next level brings, with the present state in front as soon as there is one. */
export function branchLine(b: Branch, level: number): string {
  const full = branchPrice(b, level) === null;
  const next = branchValue(b, full ? level : level + 1);
  return tx(`wd_${b}`, { n: full || !level ? next : `${branchValue(b, level)} → ${next}` });
}

/** Where the scrap goes. */
export function workshop(g: Shopper, redraw: (focus: Branch) => void): HTMLElement {
  const { scrap, shop } = g.book;
  const row = (b: Branch) => {
    const level = shop[b] ?? 0;
    const cost = branchPrice(b, level);
    const { max } = BRANCH[b];
    const e = h(
      'button',
      {
        class: `branch ${cost === null ? 'full' : scrap >= cost ? 'ok' : 'poor'}`,
        type: 'button',
        'data-branch': b,
        onclick: () => {
          if (g.forge(b)) redraw(b);
          else
            e.lastElementChild!.animate(
              [0, -5, 4, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
              { duration: 240 }
            );
        },
      },
      shopIcon(b),
      h('b', null, tx(`w_${b}`)),
      h('span', { class: 'line num' }, branchLine(b, level)),
      h('span', { class: 'many num' }, ...levelMark({ level, max }), max !== undefined && max > 5 && h('small', null, `${level}/${max}`)),
      h('span', { class: 'price num' }, cost === null ? t('ws_done') : fmt(cost))
    );
    if (max !== undefined && max > 5) e.querySelector('.many b')?.remove();
    return e;
  };
  const pay = (k: 'round' | 'boss' | 'contract' | 'shift', n: string) => h('div', null, h('dt', null, t(`sc_${k}`)), h('dd', null, n));
  return h(
    'div',
    { class: 'forge scroll' },
    h(
      'section',
      { class: 'hoard' },
      h('b', { class: 'num' }, fmt(scrap)),
      h('h1', null, t('scrap')),
      h('p', null, t('ws_intro')),
      h('h2', null, t('ws_how')),
      h(
        'dl',
        { class: 'num' },
        pay('round', `${PAY.round + 1}+`),
        pay('boss', fmt(PAY.boss)),
        pay('contract', fmt(PAY.contract)),
        pay('shift', `${fmt(PAY.shift)}+`)
      )
    ),
    h(
      'section',
      { class: 'branches' },
      ...BRANCHES.filter((b) => BRANCH[b].max !== undefined).map(row),
      h('h2', null, t('ws_endless')),
      ...BRANCHES.filter((b) => BRANCH[b].max === undefined).map(row)
    )
  );
}

export interface NightResult {
  tally: Tally;
  scrap: number;
  /** The branch the scrap is enough for now. */
  can: Branch | null;
  built: { id: WareId; level: number }[];
  contract: { name: string; prize: number } | null;
  fall?: Fall | null;
}
/** One line on what took the player down. */
export function fallLine({ by, round: n }: Fall): string {
  if (by === 'self' || by === 'fall' || by === 'other') return t(`nr_by_${by}`, { n });
  const boss = by.startsWith('boss');
  const name = tx(boss ? (by === 'boss_0' ? 'boss_name' : by) : `z_${by}`);
  // Only German writes them with a capital inside a sentence
  return t(boss ? 'nr_by_boss' : 'nr_by', { name: lang === 'de' ? name : name.toLowerCase(), n });
}
/** The cheapest branch that is still open, and how much scrap it still needs. */
export function nextBranch({ scrap, shop }: Pick<NightBook, 'scrap' | 'shop'>): { b: Branch; missing: number } | null {
  let best: { b: Branch; cost: number } | null = null;
  for (const b of BRANCHES) {
    const cost = branchPrice(b, shop[b] ?? 0);
    if (cost !== null && cost < (best?.cost ?? Infinity)) best = { b, cost };
  }
  return best && { b: best.b, missing: Math.max(0, best.cost - scrap) };
}
/** The card of the last page with the scrap and where it came from. The run is already paid into `book`. */
export function scrapCard(v: NightResult, book: Pick<NightBook, 'scrap' | 'shop'> = loadNight()): HTMLElement {
  const next = v.can ? { b: v.can, missing: 0 } : nextBranch(book);
  const name = next && tx(`w_${next.b}`);
  return h(
    'div',
    { class: 'card num' },
    v.fall && h('p', { class: 'fall' }, fallLine(v.fall)),
    h('p', { class: 'xp' }, t('nr_scrap', { n: fmt(v.scrap) })),
    h(
      'dl',
      null,
      ...scrapOf(v.tally).parts.map(([k, n]) => h('div', null, h('dt', null, `${t(`sc_${k}`)} × ${v.tally[k]}`), h('dd', null, fmt(n))))
    ),
    next &&
      h(
        'p',
        { class: 'can' },
        shopIcon(next.b),
        next.missing ? t('nr_missing', { name: name!, n: fmt(next.missing) }) : t('nr_can', { name: name! })
      )
  );
}
/** Everything that was bought and stayed, guns first. */
export function builtCard(v: NightResult): HTMLElement {
  return h(
    'div',
    { class: 'card built' },
    h('h2', null, t('nr_built')),
    v.built.length
      ? h(
          'ul',
          null,
          ...v.built.map(({ id, level }) => {
            const g = gunOf(id);
            return h(
              'li',
              null,
              g ? gunShape(g) : goodIcon(id as 'power'),
              h('span', null, wareName(id)),
              h('b', { class: 'num' }, String(level))
            );
          })
        )
      : h('p', { class: 'muted' }, t('nr_nothing')),
    v.contract &&
      h(
        'p',
        { class: 'top-job num' },
        h('span', null, `${t('nr_contract')}: ${v.contract.name}`),
        h('b', null, `+${cash(v.contract.prize)}`)
      )
  );
}
export const savedLine = (r: SavedRun): string => t('n_saved', { d: when(r.at) });
