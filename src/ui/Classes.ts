import { KNIVES } from '../view/Knife';
import { GUN_SKINS, seriesOf, skinCount } from '../view/GunSkins';
import { KNIFE_SKINS } from '../view/KnifeFinish';
import { levelOf, outfitOf, OUTFITS } from '../core/Progression';
import { classOf, cleanName, partsOf } from '../core/Storage';
import type { WeaponAttachments, WeaponId } from '../core/types';
import { fmt, t, tx } from '../i18n';
import { ATTACHMENTS, partFor, type AttachmentSpec } from '../weapons/AttachmentDefs';
import { computeStats, ratings, timeToKill } from '../weapons/Gunsmith';
import {
  LETHALS,
  otherGun,
  PERK_SLOTS,
  PERKS,
  START_IDS,
  STREAK_COST,
  STREAK_SLOTS,
  STREAKS,
  TACTICALS,
  type ClassSlot,
} from '../weapons/Kit';
import { FIRST_IDS, SECONDARY_IDS, WEAPON_DEFS, type WeaponClass } from '../weapons/WeaponDefs';
import { fill, h, svg } from './dom';
import { equipmentIcon, gunName, gunPicture, knifePicture, perkIcon, sign, streakIcon } from './icons';
import type { MenuHost } from './Menu';

type Slot = keyof WeaponAttachments;
type Page = 'primary' | 'secondary' | 'lethal' | 'tactical' | 'knife' | 'outfit' | 'perks' | 'streaks' | 'skin' | Slot;
const NIGHT_PAGES: Page[] = ['secondary', 'lethal', 'tactical', 'knife', 'outfit', 'skin'];
const GUN_CLASSES: WeaponClass[] = ['ar', 'smg', 'shotgun', 'lmg', 'dmr', 'sniper', 'pistol'];
const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
/** Sleeve, strap and glove side by side. */
/** Own names of a gun are the same in every language, those of the series are texts. */
const skinName = (id: WeaponId, i: number): string => {
  const s = seriesOf(id, i);
  return s ? tx(`series_${s.id}`) : (GUN_SKINS[id][i - 1]?.[0] ?? t('skin_plain'));
};
/** A small wave behind the name of everything that moves. */
const wave = (on: boolean): Element | false => {
  if (!on) return false;
  const e = svg('0 0 20 12', '<path d="M1 6c2-5 4-5 6 0s4 5 6 0 4-5 6 0"/>', 'wave');
  e.setAttribute('role', 'img');
  e.setAttribute('aria-label', t('skin_live'));
  return e;
};
const knifeSkin = (i: number): string => {
  const s = KNIFE_SKINS[i].series;
  return tx(s ? `series_${s.id}` : `skin_${i}`);
};
const alive = (id: WeaponId, i: number): boolean => (seriesOf(id, i)?.life ?? 'none') !== 'none';
/** Hard stripes in the colours of a skin. */
const stripes = (c: string[]) =>
  `linear-gradient(90deg,${c.map((v, i) => `${v} ${(i * 100) / c.length}% ${((i + 1) * 100) / c.length}%`).join(',')})`;
export const swatch = (i: number): HTMLElement => {
  const o = OUTFITS[i];
  const [a, b, c] = [o.sleeve, o.strap, o.glove].map(css);
  return h('i', { class: 'swatch', style: `background:linear-gradient(90deg,${a} 58%,${b} 58% 70%,${c} 70%)` });
};
/** Three above the gun, three below, each from the muzzle to the stock. */
const PINS: Slot[] = ['muzzle', 'barrel', 'optic', 'underbarrel', 'magazine', 'trigger'];
/** What a part changes, best news first. Lower is better where `less` is set. */
const EFFECTS: { k: keyof AttachmentSpec; label: string; less?: boolean }[] = [
  { k: 'range', label: 'r_range' },
  { k: 'recoilV', label: 'e_climb', less: true },
  { k: 'recoilH', label: 'e_sway', less: true },
  { k: 'hip', label: 'e_spread', less: true },
  { k: 'move', label: 'e_pace' },
  { k: 'reload', label: 'reload_time', less: true },
  { k: 'mag', label: 'magazine' },
  { k: 'head', label: 'e_head' },
  { k: 'rpm', label: 'r_fireRate' },
  { k: 'aim', label: 'e_aim', less: true },
];
function effects(s: AttachmentSpec): HTMLElement {
  const good: string[] = [];
  const bad: string[] = [];
  if (s.adsMs) (s.adsMs < 0 ? good : bad).push(`${t('ads_time')} ${s.adsMs > 0 ? '+' : '−'}${Math.abs(s.adsMs)} ms`);
  for (const { k, label, less } of EFFECTS) {
    const v = s[k] as number | undefined;
    if (v === undefined || v === 1) continue;
    (v > 1 !== !!less ? good : bad).push(`${tx(label)} ${v > 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)} %`);
  }
  if (s.heat) good.unshift(t('e_heat'));
  if (s.suppressed) good.unshift(t('e_quiet'));
  if (s.flatDamage) good.unshift(t('e_flat'));
  return h(
    'small',
    null,
    good.length > 0 && h('span', { class: 'up' }, good.join(', ')),
    bad.length > 0 && h('span', { class: 'down' }, bad.join(', '))
  );
}

/** Five classes: slots on the left, the gun and its values in the middle, choices on the right. */
export class ClassEditor {
  public gun: WeaponId;
  private page: Page = 'primary';
  private kind: 'primary' | 'secondary' = 'primary';
  private box = h('div', { class: 'classes' });
  private hover: { id?: WeaponId; part?: Partial<WeaponAttachments> } | null = null;
  private values = h('div', { class: 'values' });
  /** Free space for the gun. */
  public readonly space = h('div', { class: 'space' });
  private wires = svg('0 0 1 1', PINS.map(() => '<path/><circle r="4.5"/>').join(''), 'wires');
  private pinEls: HTMLElement[] = [];

  /** The night shift has a class of its own, with only a pistol in it. */
  private night = false;

  constructor(private g: MenuHost) {
    this.gun = classOf(g.loadout).primary;
    // One unit is one pixel
    this.wires.removeAttribute('viewBox');
  }
  /** The class that is being edited. */
  get kit(): ClassSlot {
    return this.night ? this.g.loadout.night : classOf(this.g.loadout);
  }
  private turn(night: boolean): void {
    // Coming from the pistol of the night, a class begins with its first gun again
    if (this.night && !night && this.page === 'secondary') this.page = this.kind = 'primary';
    this.night = night;
    if (night && !NIGHT_PAGES.includes(this.page)) this.page = 'secondary';
    if (night) this.kind = 'secondary';
  }
  view(): HTMLElement {
    this.turn(this.g.pick.mode === 'zombies');
    this.gun = this.kit[this.kind];
    this.sheet(false);
    this.draw();
    return this.box;
  }
  /** Redraws and gives focus and scroll position back. */
  private draw(): void {
    const key = (document.activeElement as HTMLElement | null)?.dataset?.k;
    const y = this.box.querySelector('.choices')?.scrollTop ?? 0;
    this.hover = null;
    fill(this.box, this.tabs(), this.slots(), this.bench(), this.choices());
    this.box.querySelector('.choices')!.scrollTop = y;
    if (key) this.box.querySelector<HTMLElement>(`[data-k="${key}"]`)?.focus({ preventScroll: true });
  }
  private change(fn: () => void): void {
    fn();
    this.gun = this.kit[this.kind];
    this.g.sound('click');
    this.g.changed('loadout');
    this.draw();
  }
  private open(p: Page): void {
    this.page = p;
    if (p === 'primary' || p === 'secondary') this.kind = p;
    this.box.querySelector('.choices')!.scrollTop = 0;
    this.sheet(true);
    this.change(() => {});
  }
  /** On small screens the list comes up from the edge, so the gun stays in the picture. */
  private sheet(on: boolean): void {
    this.box.classList.toggle('sheet', on);
  }
  private group(cls: string, label: string, kids: (Node | false)[]): HTMLElement {
    const e = h('div', { class: cls, role: 'radiogroup', 'aria-label': label }, ...kids);
    e.addEventListener('keydown', (ev) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[ev.key];
      const list = [...e.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
      const i = list.indexOf(ev.target as HTMLButtonElement);
      if (!d || i < 0) return;
      ev.preventDefault();
      list[(i + d + list.length) % list.length].focus();
    });
    return e;
  }

  private tabs(): HTMLElement {
    const L = this.g.loadout;
    const { night } = this;
    const name = h('input', {
      class: 'field',
      maxlength: 16,
      value: this.kit.name,
      'aria-label': t('class_name'),
      autocomplete: 'off',
      spellcheck: 'false',
    });
    name.addEventListener('change', () => this.change(() => (this.kit.name = cleanName(name.value, this.kit.name))));
    return h(
      'div',
      { class: 'classbar' },
      this.group('classtabs', t('classes'), [
        ...L.classes.map((c, i) =>
          h(
            'button',
            {
              role: 'radio',
              'aria-checked': String(!night && i === L.active),
              'data-k': `class${i}`,
              onclick: () =>
                this.change(() => {
                  L.active = i;
                  this.turn(false);
                }),
            },
            c.name
          )
        ),
        h(
          'button',
          {
            class: 'night',
            role: 'radio',
            'aria-checked': String(night),
            'data-k': 'night',
            onclick: () => this.change(() => this.turn(true)),
          },
          t('m_zombies')
        ),
      ]),
      !night && h('label', { class: 'rename' }, sign('edit'), name)
    );
  }
  private slots(): HTMLElement {
    const c = this.kit;
    const row = (p: Page, label: string, value: string, ...art: Element[]) =>
      h(
        'button',
        { class: 'slot', 'data-k': p, 'aria-pressed': String(p === this.page), onclick: () => this.open(p) },
        h('span', null, h('small', null, label), value),
        h('span', { class: 'art' }, ...art)
      );
    return h(
      'div',
      { class: 'slots scroll' },
      !this.night && row('primary', t('primary'), gunName(c.primary), gunPicture(c.primary, this.g.progress.skins[c.primary])),
      row(
        'secondary',
        t(this.night ? 'start_gun' : 'secondary'),
        gunName(c.secondary),
        gunPicture(c.secondary, this.g.progress.skins[c.secondary])
      ),
      row('lethal', t('lethal'), tx(`t_${c.lethal}`), equipmentIcon(c.lethal)),
      row('tactical', t('tactical'), tx(`t_${c.tactical}`), equipmentIcon(c.tactical)),
      row('knife', t('knife'), KNIVES[c.knife.kind], knifePicture(c.knife.kind, c.knife.skin)),
      row('outfit', t('outfit'), tx(`outfit_${outfitOf(this.g.progress)}`), swatch(outfitOf(this.g.progress))),
      !this.night && row('perks', t('perks'), c.perks.map((p) => tx(`perk_${p}`)).join(', '), ...c.perks.map(perkIcon)),
      !this.night && row('streaks', t('streaks'), c.streaks.map((s) => tx(`st_${s}`)).join(', '), ...c.streaks.map(streakIcon))
    );
  }
  /** What lies on the bench. */
  get shows(): 'gun' | 'knife' | 'outfit' {
    return this.page === 'knife' || this.page === 'outfit' ? this.page : 'gun';
  }
  private bench(): HTMLElement {
    const att = partsOf(this.kit, this.gun);
    const n = this.g.progress.skins[this.gun] ?? 0;
    const colors = seriesOf(this.gun, n)?.colors ?? GUN_SKINS[this.gun][n - 1]?.[2];
    const part = (p: Page, label: string, value: string) =>
      h('button', { 'data-k': p, 'aria-pressed': String(p === this.page), onclick: () => this.open(p) }, h('small', null, label), value);
    const { knife } = this.kit;
    if (this.shows !== 'gun') {
      const worn = outfitOf(this.g.progress);
      this.pinEls = [];
      return h(
        'div',
        { class: 'bench' },
        this.shows === 'knife'
          ? h('div', { class: 'name' }, h('h1', null, KNIVES[knife.kind]), h('p', null, knifeSkin(knife.skin)))
          : h('div', { class: 'name' }, h('h1', null, tx(`outfit_${worn}`)), h('p', null, t('outfit_note'))),
        this.space
      );
    }
    this.pinEls = this.night ? [] : PINS.map((s) => part(s, tx(`slot_${s}`), tx(`a_${att[s]}`)));
    this.drawValues();
    return h(
      'div',
      { class: 'bench' },
      h(
        'div',
        { class: 'name' },
        h('h1', null, gunName(this.gun)),
        h(
          'button',
          { class: 'paint', 'data-k': 'skin', 'aria-pressed': String(this.page === 'skin'), onclick: () => this.open('skin') },
          h('i', { class: 'swatch', style: `background:${stripes(colors ?? [css(WEAPON_DEFS[this.gun].accent)])}` }),
          h('span', null, `${t('camo')}: `, h('b', null, skinName(this.gun, n))),
          wave(alive(this.gun, n))
        )
      ),
      this.night ? h('p', { class: 'plain' }, t('start_note')) : h('div', { class: 'partbar' }, ...this.pinEls.slice(0, 3)),
      this.space,
      !this.night && h('div', { class: 'partbar' }, ...this.pinEls.slice(3)),
      this.values,
      !this.night && this.wires
    );
  }
  /** Draws a line from each part button to its place on the gun, given in pixels of the window. */
  pins(at: number[][]): void {
    if (at.length !== this.pinEls.length || !at.length) return;
    const o = this.wires.getBoundingClientRect();
    if (!o.width) return;
    this.pinEls.forEach((b, i) => {
      const r = b.getBoundingClientRect();
      const [x0, x, y] = [r.left + r.width / 2 - o.left, at[i][0] - o.left, at[i][1] - o.top];
      const y0 = (i < 3 ? r.bottom : r.top) - o.top;
      // Straight out of the button, then at an angle to the gun
      const d = `M${x0.toFixed(1)} ${y0.toFixed(1)}v${i < 3 ? 14 : -14}L${x.toFixed(1)} ${y.toFixed(1)}`;
      const [line, dot] = [this.wires.children[i * 2], this.wires.children[i * 2 + 1]];
      line.setAttribute('d', d);
      dot.setAttribute('cx', x.toFixed(1));
      dot.setAttribute('cy', y.toFixed(1));
      const on = b.getAttribute('aria-pressed') === 'true' ? 'on' : '';
      line.setAttribute('class', on);
      dot.setAttribute('class', on);
    });
  }
  /** Bars of the equipped gun, with the difference to whatever the pointer or the focus is on. */
  private drawValues(): void {
    const c = this.kit;
    const now = computeStats(this.gun, partsOf(c, this.gun));
    const id = this.hover?.id ?? this.gun;
    const next = computeStats(id, { ...partsOf(c, id), ...this.hover?.part });
    const [a, b] = [ratings(now), ratings(next)];
    const fact = (label: string, v: number, old: number, unit: string, digits = 0) =>
      h('div', null, h('small', null, label), h('b', { class: v === old ? '' : v < old ? 'up' : 'down' }, `${fmt(v, digits)}${unit}`));
    fill(
      this.values,
      h(
        'div',
        { class: 'bars' },
        ...(Object.keys(a) as (keyof typeof a)[]).flatMap((k) => [
          h('span', null, tx(`r_${k}`)),
          h('i', {
            class: b[k] > a[k] ? 'up' : b[k] < a[k] ? 'down' : '',
            style: `--v:${Math.min(a[k], b[k]) / 100};--o:${Math.max(a[k], b[k]) / 100}`,
          }),
        ])
      ),
      h(
        'div',
        { class: 'numbers num' },
        fact(t('ttk_at', { n: 10 }), timeToKill(next, 10) * 1000, timeToKill(now, 10) * 1000, ' ms'),
        fact(t('ttk_at', { n: 40 }), timeToKill(next, 40) * 1000, timeToKill(now, 40) * 1000, ' ms'),
        fact(t('ads_time'), next.adsMs, now.adsMs, ' ms'),
        fact(t('reload_time'), next.reloadSec, now.reloadSec, ' s', 1)
      )
    );
  }

  private option(
    k: string,
    on: boolean,
    pick: () => void,
    kids: (Node | string | false)[],
    o: { many?: boolean; disabled?: boolean; hover?: ClassEditor['hover'] } = {}
  ): HTMLElement {
    const show = (v: ClassEditor['hover']) => () => {
      this.hover = v;
      this.drawValues();
    };
    const look = o.hover && { onpointerenter: show(o.hover), onfocus: show(o.hover), onpointerleave: show(null), onblur: show(null) };
    return h(
      'button',
      {
        class: 'option',
        role: o.many ? 'checkbox' : 'radio',
        'aria-checked': String(on),
        'data-k': `o-${k}`,
        disabled: o.disabled,
        onclick: () => this.change(pick),
        ...look,
      },
      ...kids
    );
  }
  private choices(): HTMLElement {
    const c = this.kit;
    const p = this.page;
    const text = (name: string, note: string) => h('span', null, name, h('small', null, note));
    /** The oldest pick makes room for the new one. */
    const swap = <T>(list: T[], v: T, max: number): T[] => (list.includes(v) ? list : [...list.slice(list.length - max + 1), v]);
    let title: string;
    let kids: (Node | false)[];
    if (p === 'primary' || p === 'secondary') {
      const ids = this.night ? START_IDS : p === 'primary' ? FIRST_IDS : SECONDARY_IDS;
      title = t(this.night ? 'start_gun' : p);
      const card = (id: WeaponId) => {
        const { bonus, weaponClass } = WEAPON_DEFS[id];
        return this.option(
          id,
          c[p] === id,
          () => {
            c[p] = id;
            if (!this.night) c.secondary = otherGun(c.primary, c.secondary);
          },
          [
            bonus ? text(gunName(id), `${tx(`wt_${weaponClass}`)}. ${tx(`bonus_${id}`)}`) : h('span', null, gunName(id)),
            gunPicture(id, this.g.progress.skins[id]),
          ],
          { hover: { id }, disabled: !this.night && p === 'secondary' && c.primary === id }
        );
      };
      const extra = ids.filter((id) => WEAPON_DEFS[id].bonus);
      kids = [
        extra.length > 0 && h('div', { class: 'bonus' }, h('h3', null, t('bonus')), ...extra.map(card)),
        ...GUN_CLASSES.flatMap((k) => {
          const list = ids.filter((id) => WEAPON_DEFS[id].weaponClass === k && !WEAPON_DEFS[id].bonus);
          return list.length ? [h('h3', null, tx(`w_${k}`)), ...list.map(card)] : [];
        }),
      ];
    } else if (p === 'lethal') {
      title = t('lethal');
      kids = LETHALS.map((v) =>
        this.option(v, c.lethal === v, () => (c.lethal = v), [equipmentIcon(v), text(tx(`t_${v}`), tx(`td_${v}`))])
      );
    } else if (p === 'tactical') {
      title = t('tactical');
      kids = TACTICALS.map((v) =>
        this.option(v, c.tactical === v, () => (c.tactical = v), [equipmentIcon(v), text(tx(`t_${v}`), tx(`td_${v}`))])
      );
    } else if (p === 'perks') {
      title = t('pick_n', { n: PERK_SLOTS });
      kids = PERKS.map((v) =>
        this.option(
          v,
          c.perks.includes(v),
          () => (c.perks = swap(c.perks, v, PERK_SLOTS)),
          [perkIcon(v), text(tx(`perk_${v}`), tx(`pd_${v}`))],
          { many: true }
        )
      );
    } else if (p === 'streaks') {
      title = t('pick_n', { n: STREAK_SLOTS });
      kids = STREAKS.map((v) =>
        this.option(
          v,
          c.streaks.includes(v),
          () => (c.streaks = swap(c.streaks, v, STREAK_SLOTS).sort((x, y) => STREAK_COST[x] - STREAK_COST[y])),
          [streakIcon(v), text(tx(`st_${v}`), tx(`sd_${v}`)), h('b', { class: 'num' }, String(STREAK_COST[v]))],
          { many: true }
        )
      );
    } else if (p === 'knife') {
      const k = c.knife;
      title = t('knife');
      kids = [
        h('h3', null, t('knife_model')),
        ...KNIVES.map((name, i) =>
          this.option(`knife${i}`, k.kind === i, () => (k.kind = i), [h('span', null, name), knifePicture(i, k.skin)])
        ),
        h('h3', null, t('camo')),
        ...KNIFE_SKINS.map((f, i) =>
          this.option(`skin${i}`, k.skin === i, () => (k.skin = i), [
            h('i', { class: 'swatch', style: `background:linear-gradient(90deg,${f.stops.join(',')})` }),
            h('span', null, knifeSkin(i), wave((f.series?.life ?? 'none') !== 'none')),
          ])
        ),
      ];
    } else if (p === 'outfit') {
      const P = this.g.progress;
      const { level } = levelOf(P.xp);
      title = t('outfit');
      kids = [
        h('h3', null, t('every_class')),
        ...OUTFITS.map((o, i) =>
          this.option(
            `outfit${i}`,
            outfitOf(P) === i,
            () => (P.outfit = i),
            [swatch(i), o.level > level ? text(tx(`outfit_${i}`), t('from_level', { n: o.level })) : h('span', null, tx(`outfit_${i}`))],
            { disabled: o.level > level }
          )
        ),
      ];
    } else if (p === 'skin') {
      const { skins, mastery } = this.g.progress;
      const id = this.gun;
      title = t('camo');
      kids = [
        h('h3', null, t('kills_with', { n: fmt(mastery[id] ?? 0) })),
        ...Array.from({ length: skinCount(id) + 1 }, (_, i) => {
          const own = GUN_SKINS[id].length;
          const o = this.option(`skin${i}`, (skins[id] ?? 0) === i, () => (skins[id] = i), [
            h('span', null, skinName(id, i), wave(alive(id, i))),
            gunPicture(id, i),
          ]);
          return i === own + 1 ? [h('h3', null, t('skins_all')), o] : i === 1 ? [h('h3', null, t('skins_own')), o] : o;
        }).flat(),
      ];
    } else {
      const att = partsOf(c, this.gun);
      const all = ATTACHMENTS[p] as Record<string, AttachmentSpec>;
      title = tx(`slot_${p}`);
      kids = Object.keys(all)
        .filter((v) => p !== 'underbarrel' || WEAPON_DEFS[this.gun].slot === 'primary' || v === 'none' || v === 'laser')
        .map((v) =>
          this.option(
            v,
            att[p] === v,
            () => (c.book[this.gun] = { ...att, [p]: v } as WeaponAttachments),
            [h('span', null, tx(`a_${v}`), effects(partFor(all[v], WEAPON_DEFS[this.gun].slot === 'secondary')))],
            { hover: { part: { [p]: v } } }
          )
        );
    }
    return h(
      'div',
      { class: 'choices scroll' },
      h(
        'header',
        null,
        h('h2', null, title),
        h('button', { class: 'shut', 'aria-label': t('close'), onclick: () => this.sheet(false) }, '×')
      ),
      this.group('list', title, kids)
    );
  }
}
