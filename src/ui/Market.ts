import type { Offer } from '../core/Offer';
import type { WeaponId } from '../core/types';
import { fmt, t, tx } from '../i18n';
import { SHELVES, shortPoints, type GoodId, type WareId } from '../modes/goods';
import { gunOf } from '../modes/nightMarket';
import { WEAPON_DEFS } from '../weapons/WeaponDefs';
import { fill, h, Txt, toggle, Var } from './dom';
import { goodIcon, gunName, gunShape, shelfIcon } from './icons';

/** Points with separators as long as they fit, shortened after that. */
export const cash = (n: number): string => (n < 100_000 ? fmt(Math.floor(n)) : shortPoints(n));
export const wareName = (id: WareId): string => {
  const g = gunOf(id);
  return g ? gunName(g) : tx(`g_${id}`);
};
const digits = (n: number): string => fmt(n, Number.isInteger(n) ? 0 : n < 10 ? 2 : 1);
/** One line on what the next level does. From the second one on it also says what it does now. */
export function wareLine(o: Offer): string {
  const next = o.next === null ? '' : digits(o.next);
  const n = o.now === null || o.state === 'full' ? next : `${digits(o.now)} → ${next}`;
  return tx(gunOf(o.id) ? 'gun_box' : `gd_${o.id}`, { n });
}

export interface MarketView {
  points: number;
  /** Seconds left of the break, 0 while a round is on. */
  wait: number;
  round: number;
  /** Zombies left in the round. */
  left: number;
  /** Who wants the next round now. */
  ready: { me: boolean; n: number; of: number };
  weapon: WeaponId;
  offers: Offer[];
  best: Offer[];
  /** Trophies to choose one from. They take the place of `best` until that is done. */
  trophies: Offer[];
}
export interface MarketHost {
  view(): MarketView;
  buy(ware: WareId): void;
  next(): void;
  close(): void;
  sound(k: 'hover' | 'click' | 'deny'): void;
}

/** Seconds a key or button is held until it buys again, and between two purchases after that. */
const HOLD = 0.42;
const REPEAT = 0.13;
const REFRESH = 0.12;
/** Columns of the shelf with the guns. All others are lists. */
const GUN_COLS = 3;

type Tab = (typeof SHELVES)[number];
interface Row {
  id: WareId;
  el: HTMLButtonElement;
  line: Txt;
  level: HTMLElement;
  price: Txt;
  key: string;
}

/**
 * The market of the night shift: the right half of the screen. The left half stays free, because the night goes on.
 * It never reads keys on its own. Whoever opens it hands them over with `code`.
 */
export class Market {
  public readonly el = h('section', { class: 'market', role: 'dialog', hidden: true });
  private shelf: Tab = 'perks';
  private host: MarketHost | null = null;
  private v: MarketView | null = null;
  private rows: Row[] = [];
  private sel = -1;
  private list = h('div', { class: 'wares' });
  private tabs: HTMLButtonElement[] = [];
  private note = h('p', { class: 'mk-note' });
  private purse = h('b', { class: 'num' });
  private nPurse = new Txt(this.purse);
  private time = h('b', { class: 'num' });
  private nTime = new Txt(this.time);
  private timeName = h('small', null);
  private nTimeName = new Txt(this.timeName);
  private bar = h('div', { class: 'mk-time' }, h('i', null));
  private vBar = new Var(this.bar, '--v', '', 0.004);
  private longest = 1;
  private nextBtn = h('button', { class: 'mk-next', type: 'button', tabindex: -1 });
  private nextKey = '';
  private bestEl = h('div', { class: 'mk-best' });
  private bestName = h('h3', null);
  private bestKey = '';
  private best: Offer[] = [];
  private lastBtn = h('button', { class: 'mk-last', type: 'button', tabindex: -1, hidden: true });
  private last: WareId | null = null;
  private shut = h('button', { class: 'mk-shut', type: 'button', tabindex: -1 });
  private held: { ware: WareId; t: number } | null = null;
  private refreshT = 0;
  private keys = { market: 'B', next: 'N' };

  constructor(root: HTMLElement) {
    this.nextBtn.addEventListener('click', () => this.host?.next());
    this.shut.addEventListener('click', () => this.host?.close());
    this.el.append(
      h(
        'header',
        null,
        h('div', { class: 'mk-purse' }, this.purse, h('small', null, '')),
        h('div', { class: 'mk-clock' }, this.time, this.timeName),
        this.nextBtn,
        this.shut
      ),
      this.bar,
      h('nav', null),
      this.note,
      this.list,
      h('footer', null, h('div', null, this.bestName, this.lastBtn), this.bestEl)
    );
    root.append(this.el);
    const release = () => (this.held = null);
    for (const e of ['pointerup', 'pointercancel', 'blur']) addEventListener(e, release);
    this.press(this.lastBtn, () => this.last);
    // The page behind must neither scroll nor aim
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    // No button may keep the focus, or the space bar would press it instead of jumping
    this.el.addEventListener('mousedown', (e) => e.preventDefault());
  }
  get open(): boolean {
    return !this.el.hidden;
  }
  show(host: MarketHost, look: { accent: string; market: string; next: string }): void {
    this.host = host;
    this.keys = look;
    this.el.style.setProperty('--accent', look.accent);
    this.el.setAttribute('aria-label', t('market'));
    this.el.querySelector('.mk-purse small')!.textContent = t('s_cash');
    fill(this.shut, h('span', { class: 'keycap' }, look.market), h('span', null, t('close')));
    this.longest = 1;
    this.nextKey = this.bestKey = '';
    this.last = null;
    this.lastBtn.hidden = true;
    this.tabs = SHELVES.map((s, i) =>
      h(
        'button',
        { type: 'button', tabindex: -1, onclick: () => this.go(s) },
        h('span', { class: 'keycap' }, String(i + 1)),
        shelfIcon(s),
        h('span', null, tx(`sh_${s}`))
      )
    );
    fill(this.el.querySelector('nav')!, ...this.tabs);
    this.el.hidden = false;
    this.v = host.view();
    this.go(this.shelf, true);
    this.refresh();
  }
  hide(): void {
    this.el.hidden = true;
    this.held = null;
    this.host = null;
  }

  // ---- input --------------------------------------------------------------------

  /** A key, mouse or pad button. False when the market has no use for it. */
  code(code: string, down: boolean): boolean {
    const n = Number(/^(?:Digit|Numpad)(\d)$/.exec(code)?.[1] ?? NaN);
    const to = { ArrowUp: -1, ArrowDown: 1, Pad12: -1, Pad13: 1 }[code];
    const side = { ArrowLeft: -1, ArrowRight: 1, Pad14: -1, Pad15: 1 }[code];
    const buys = code === 'Enter' || code === 'KeyF' || code === 'Pad0';
    const known = n >= 0 || to || side || buys || /^Pad[1345]$/.test(code);
    if (!known) return false;
    if (!down) {
      if (n >= 0 || buys) this.held = null;
      return true;
    }
    if (n >= 1 && n <= 6) this.go(SHELVES[n - 1]);
    else if (n >= 7) this.hold(this.best[n - 7]?.id);
    else if (n === 0) this.hold(this.last);
    else if (to) this.move(to * this.cols);
    else if (side) {
      if (this.cols > 1) this.move(side);
      else this.turn(side);
    } else if (buys) this.hold(this.rows[this.sel]?.id);
    else if (code === 'Pad4') this.turn(-1);
    else if (code === 'Pad5') this.turn(1);
    else if (code === 'Pad3') this.host?.next();
    else this.host?.close();
    return true;
  }
  private get cols(): number {
    return this.shelf === 'guns' ? GUN_COLS : 1;
  }
  private turn(by: number): void {
    this.go(SHELVES[(SHELVES.indexOf(this.shelf) + by + SHELVES.length) % SHELVES.length]);
  }
  private move(by: number): void {
    const n = this.rows.length;
    this.select(this.sel < 0 ? 0 : Math.min(n - 1, Math.max(0, this.sel + by)));
    this.rows[this.sel]?.el.scrollIntoView({ block: 'nearest' });
    this.host?.sound('hover');
  }
  private select(i: number): void {
    this.sel = i;
    this.rows.forEach((r, k) => toggle(r.el, 'sel', k === i));
  }
  private hold(ware: WareId | null | undefined): void {
    if (!ware) return;
    // The next three trophies would be under the same key
    this.held = ware.startsWith('trophy_') ? null : { ware, t: HOLD };
    this.buy(ware);
  }
  private press(e: HTMLElement, ware: () => WareId | null): void {
    e.addEventListener('pointerdown', (ev) => {
      if (ev.button === 0) this.hold(ware());
    });
    e.addEventListener('pointerleave', () => (this.held = null));
    // Without a pointer, for example from a screen reader
    e.addEventListener('click', (ev) => {
      if (ev.detail === 0 && !this.held) this.hold(ware());
      this.held = null;
    });
  }
  private buy(ware: WareId): void {
    const o = this.v?.offers.find((x) => x.id === ware);
    if (!o || !this.host) return;
    if (o.state !== 'ok') {
      this.held = null;
      this.refuse(ware);
      this.host.sound('deny');
      return;
    }
    this.host.buy(ware);
    this.refreshT = 0;
  }

  // ---- answers --------------------------------------------------------------------

  /** Something really changed hands. */
  bought(ware: WareId): void {
    if (ware.startsWith('trophy_')) {
      this.refreshT = 0;
      return;
    }
    this.last = ware;
    if (!this.open) return;
    fill(this.lastBtn, h('span', null, t('mk_last', { name: wareName(ware) })), h('span', { class: 'keycap' }, '0'));
    this.lastBtn.hidden = false;
    const e = this.rows.find((r) => r.id === ware)?.el;
    e?.getAnimations().forEach((a) => a.cancel());
    e?.animate([{ backgroundColor: '#ffc21a', color: '#14202b' }, {}], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
    this.refreshT = 0;
  }
  private refuse(ware: WareId): void {
    const e = this.rows.find((r) => r.id === ware)?.el.lastElementChild;
    e?.animate(
      [0, -5, 4, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 240, easing: 'ease-out' }
    );
  }

  // ---- picture ----------------------------------------------------------------------

  frame(dt: number): void {
    if (!this.open || !this.host) return;
    if (this.held && (this.held.t -= dt) <= 0) {
      this.held.t = REPEAT;
      this.buy(this.held.ware);
    }
    if ((this.refreshT -= dt) > 0) return;
    this.refreshT = REFRESH;
    this.v = this.host.view();
    this.refresh();
  }
  private go(s: Tab, quiet = false): void {
    if (s === this.shelf && !quiet) return;
    this.shelf = s;
    this.held = null;
    this.sel = -1;
    if (!quiet) this.host?.sound('click');
    SHELVES.forEach((x, i) => {
      this.tabs[i].setAttribute('aria-current', String(x === s));
      this.tabs[i].tabIndex = -1;
    });
    this.list.className = `wares ${s === 'guns' ? 'grid' : ''}`;
    this.rows = (this.v?.offers ?? []).filter((o) => o.shelf === s).map((o, i) => this.row(o, i));
    fill(this.list, ...this.rows.map((r) => r.el));
    this.list.scrollTop = 0;
    this.refresh();
  }
  private row(o: Offer, i: number): Row {
    const g = gunOf(o.id);
    const line = h('span', { class: 'line' });
    const level = h('span', { class: 'many num' });
    const price = h('span', { class: 'price num' });
    const el = h(
      'button',
      { class: 'ware', type: 'button', tabindex: -1 },
      g ? gunShape(g) : goodIcon(o.id as GoodId),
      h('b', null, wareName(o.id)),
      line,
      level,
      price
    );
    // Only a mouse that moves selects. A list that appears below a resting one must not
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && this.sel !== i && (e.movementX || e.movementY)) this.select(i);
    });
    this.press(el, () => o.id);
    return { id: o.id, el, line: new Txt(line), level, price: new Txt(price), key: '' };
  }
  private refresh(): void {
    const { v } = this;
    if (!v) return;
    this.nPurse.set(cash(v.points));
    const rest = v.wait > 0;
    this.longest = Math.max(this.longest, v.wait);
    this.vBar.set(rest ? v.wait / this.longest : 0);
    this.nTime.set(rest ? String(Math.ceil(v.wait)) : v.left > 0 ? String(v.left) : '');
    this.nTimeName.set(rest ? t('mk_break') : t('mk_round', { n: v.round }));
    toggle(this.el, 'fight', !rest);
    const nk = `${rest}|${v.ready.me}|${v.ready.n}|${v.ready.of}`;
    if (nk !== this.nextKey) {
      this.nextKey = nk;
      this.nextBtn.hidden = !rest;
      toggle(this.nextBtn, 'on', v.ready.me);
      fill(
        this.nextBtn,
        h('span', { class: 'keycap' }, this.keys.next),
        h('span', null, t('mk_ready')),
        v.ready.of > 1 && h('span', { class: 'num' }, `${v.ready.n}/${v.ready.of}`)
      );
    }
    const name = gunName(v.weapon);
    this.note.textContent = {
      guns: t('mk_swap', { name }),
      ammo: t('mk_gun', { name }),
      perks: t('mk_forever'),
      training: t('mk_hold'),
      gear: t('mk_hold'),
      base: t('mk_team'),
    }[this.shelf];
    for (const r of this.rows) {
      const o = v.offers.find((x) => x.id === r.id);
      if (!o) continue;
      const key = `${o.state}|${o.level}|${o.price}|${o.now}|${o.next}`;
      if (key === r.key) continue;
      r.key = key;
      r.el.className = `ware ${o.state}${r.el.classList.contains('sel') ? ' sel' : ''}`;
      const g = gunOf(o.id);
      r.line.set(g ? `${tx(`wt_${WEAPON_DEFS[g].weaponClass}`)}, ${digits(o.next ?? 0)}` : wareLine(o));
      r.price.set(
        o.state === 'full'
          ? t('mk_full')
          : o.state === 'own'
            ? t('mk_own')
            : o.state === 'later'
              ? t('mk_from', { n: o.from })
              : cash(o.price)
      );
      fill(r.level, ...levelMark(o));
    }
    const won = v.trophies.length > 0;
    this.best = won ? v.trophies : v.best;
    toggle(this.bestEl, 'won', won);
    toggle(this.bestName, 'won', won);
    const bk = this.best.map((o) => `${o.id}${o.state}${o.price}`).join();
    if (bk !== this.bestKey) {
      this.bestKey = bk;
      this.bestName.textContent = t(won ? 'mk_trophy' : v.best.some((o) => o.state === 'ok') || !v.best.length ? 'mk_worth' : 'mk_soon');
      fill(
        this.bestEl,
        ...this.best.map((o, i) => {
          const e = h(
            'button',
            { class: `tipp ${o.state}`, type: 'button', tabindex: -1 },
            h('span', { class: 'keycap' }, String(i + 7)),
            h('b', null, wareName(o.id)),
            won ? goodIcon(o.id as GoodId) : h('span', { class: 'price num' }, cash(o.price)),
            h('small', { class: 'num' }, wareLine(o))
          );
          this.press(e, () => o.id);
          return e;
        })
      );
    }
  }
}

/** Slanted ticks where there is a highest level, otherwise the number alone. */
export function levelMark(o: { level: number; max?: number; spent?: boolean }): Node[] {
  if (o.max !== undefined && o.max <= 5)
    return [h('i', { class: 'lvs' }, ...Array.from({ length: o.max }, (_, i) => h('i', { class: i < o.level ? 'on' : undefined })))];
  if (o.spent || o.level < 1) return [];
  return [h('b', null, String(o.level))];
}
