import { KNIVES } from '../view/Knife';
import { KNIFE_SKINS } from '../view/KnifeFinish';
import { camoTier, CAMO_STEPS } from '../core/Progression';
import { classOf, cleanName, partsOf } from '../core/Storage';
import type { WeaponAttachments, WeaponId } from '../core/types';
import { fmt, t, tx } from '../i18n';
import { ATTACHMENTS, partFor, SLOTS, type AttachmentSpec } from '../weapons/AttachmentDefs';
import { computeStats, ratings, timeToKill } from '../weapons/Gunsmith';
import { LETHALS, otherGun, PERK_SLOTS, PERKS, STREAK_COST, STREAK_SLOTS, STREAKS, TACTICALS } from '../weapons/Kit';
import { FIRST_IDS, SECONDARY_IDS, WEAPON_DEFS, type WeaponClass } from '../weapons/WeaponDefs';
import { fill, h } from './dom';
import { causeMark, equipmentIcon, gunName, gunPicture, perkIcon, sign, streakIcon } from './icons';
import type { MenuHost } from './Menu';

type Slot = keyof WeaponAttachments;
type Page = 'primary' | 'secondary' | 'lethal' | 'tactical' | 'knife' | 'perks' | 'streaks' | 'camo' | Slot;
const GUN_CLASSES: WeaponClass[] = ['ar', 'smg', 'shotgun', 'lmg', 'dmr', 'sniper', 'pistol'];
const CAMO_COLOR = ['#8a939b', '#5a7382', '#2a2d31', '#ff4b1f', '#d9a83a'];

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
  if (s.id === 'thermal') good.unshift(t('e_heat'));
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

  constructor(private g: MenuHost) {
    this.gun = classOf(g.loadout).primary;
  }
  view(): HTMLElement {
    this.gun = classOf(this.g.loadout)[this.kind];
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
    this.gun = classOf(this.g.loadout)[this.kind];
    this.g.sound('click');
    this.g.changed('loadout');
    this.draw();
  }
  private open(p: Page): void {
    this.page = p;
    if (p === 'primary' || p === 'secondary') this.kind = p;
    this.box.querySelector('.choices')!.scrollTop = 0;
    this.change(() => {});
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
    const name = h('input', {
      class: 'field',
      maxlength: 16,
      value: classOf(L).name,
      'aria-label': t('class_name'),
      autocomplete: 'off',
      spellcheck: 'false',
    });
    name.addEventListener('change', () => this.change(() => (classOf(L).name = cleanName(name.value, classOf(L).name))));
    return h(
      'div',
      { class: 'classbar' },
      this.group(
        'classtabs',
        t('classes'),
        L.classes.map((c, i) =>
          h(
            'button',
            {
              role: 'radio',
              'aria-checked': String(i === L.active),
              'data-k': `class${i}`,
              onclick: () => this.change(() => (L.active = i)),
            },
            c.name
          )
        )
      ),
      h('label', { class: 'rename' }, sign('edit'), name)
    );
  }
  private slots(): HTMLElement {
    const c = classOf(this.g.loadout);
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
      row('primary', t('primary'), gunName(c.primary), gunPicture(c.primary)),
      row('secondary', t('secondary'), gunName(c.secondary), gunPicture(c.secondary)),
      row('lethal', t('lethal'), tx(`t_${c.lethal}`), equipmentIcon(c.lethal)),
      row('tactical', t('tactical'), tx(`t_${c.tactical}`), equipmentIcon(c.tactical)),
      row('knife', t('knife'), KNIVES[this.g.progress.knife.kind], causeMark('melee')),
      row('perks', t('perks'), c.perks.map((p) => tx(`perk_${p}`)).join(', '), ...c.perks.map(perkIcon)),
      row('streaks', t('streaks'), c.streaks.map((s) => tx(`st_${s}`)).join(', '), ...c.streaks.map(streakIcon))
    );
  }
  /** The knife lies on the bench instead of the gun. */
  get blade(): boolean {
    return this.page === 'knife';
  }
  private bench(): HTMLElement {
    const att = partsOf(classOf(this.g.loadout), this.gun);
    const camo = this.g.progress.camo[this.gun] ?? 0;
    const part = (p: Page, label: string, value: string) =>
      h('button', { 'data-k': p, 'aria-pressed': String(p === this.page), onclick: () => this.open(p) }, h('small', null, label), value);
    this.drawValues();
    return h(
      'div',
      { class: 'bench' },
      h('h1', null, this.blade ? KNIVES[this.g.progress.knife.kind] : gunName(this.gun)),
      !this.blade &&
        h(
          'div',
          { class: 'under' },
          this.values,
          h(
            'div',
            { class: 'partbar' },
            ...SLOTS.map((s) => part(s, tx(`slot_${s}`), tx(`a_${att[s]}`))),
            part('camo', t('camo'), tx(`camo_${camo}`))
          )
        )
    );
  }
  /** Bars of the equipped gun, with the difference to whatever the pointer or the focus is on. */
  private drawValues(): void {
    const c = classOf(this.g.loadout);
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
    const c = classOf(this.g.loadout);
    const p = this.page;
    const text = (name: string, note: string) => h('span', null, name, h('small', null, note));
    /** The oldest pick makes room for the new one. */
    const swap = <T>(list: T[], v: T, max: number): T[] => (list.includes(v) ? list : [...list.slice(list.length - max + 1), v]);
    let title: string;
    let kids: (Node | false)[];
    if (p === 'primary' || p === 'secondary') {
      const ids = p === 'primary' ? FIRST_IDS : SECONDARY_IDS;
      title = t(p);
      kids = GUN_CLASSES.flatMap((k) => {
        const list = ids.filter((id) => WEAPON_DEFS[id].weaponClass === k);
        return list.length
          ? [
              h('h3', null, tx(`w_${k}`)),
              ...list.map((id) =>
                this.option(
                  id,
                  c[p] === id,
                  () => {
                    c[p] = id;
                    c.secondary = otherGun(c.primary, c.secondary);
                  },
                  [h('span', null, gunName(id)), gunPicture(id)],
                  { hover: { id }, disabled: p === 'secondary' && c.primary === id }
                )
              ),
            ]
          : [];
      });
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
      const k = this.g.progress.knife;
      title = t('knife');
      kids = [
        h('h3', null, t('knife_all')),
        ...KNIVES.map((name, i) => this.option(`knife${i}`, k.kind === i, () => (k.kind = i), [h('span', null, name)])),
        h('h3', null, t('camo')),
        ...KNIFE_SKINS.map((f, i) =>
          this.option(`skin${i}`, k.skin === i, () => (k.skin = i), [
            h('i', { class: 'swatch', style: `background:linear-gradient(90deg,${f.stops.join(',')})` }),
            h('span', null, tx(`skin_${i}`)),
          ])
        ),
      ];
    } else if (p === 'camo') {
      const P = this.g.progress;
      const kills = P.mastery[this.gun] ?? 0;
      title = t('camo');
      kids = CAMO_COLOR.map((color, i) =>
        this.option(
          `camo${i}`,
          (P.camo[this.gun] ?? 0) === i,
          () => (P.camo[this.gun] = i),
          [
            h('i', { class: 'swatch', style: `background:${color}` }),
            text(tx(`camo_${i}`), i > camoTier(kills) ? t('camo_need', { n: CAMO_STEPS[i - 1] }) : t('kills_with', { n: fmt(kills) })),
          ],
          { disabled: i > camoTier(kills) }
        )
      );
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
    return h('div', { class: 'choices scroll' }, h('h2', null, title), this.group('list', title, kids));
  }
}
