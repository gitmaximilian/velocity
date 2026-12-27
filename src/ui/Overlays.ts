import type { Reward } from '../core/Progression';
import type { Loadout } from '../core/Storage';
import type { MapId } from '../core/types';
import { t, tx } from '../i18n';
import { WEAPON_DEFS } from '../weapons/WeaponDefs';
import { fill, h } from './dom';
import { table, type BoardRow } from './Hud';
import { gunPicture } from './icons';
import { thumb } from './Menu';

export interface ResultView {
  title: string;
  sub: string;
  head: string[];
  rows: BoardRow[];
  reward: Reward | null;
  goals: string[];
  stats: [string, string][];
  actions: { label: string; lead?: boolean; run: () => void }[];
}

/** Pause, result, loading and notices. One at a time, focus stays inside. */
export class Overlays {
  private box = h('div', { hidden: true });
  private loadBox = h('div', { class: 'load', hidden: true });
  private toastEl: HTMLElement | null = null;
  public kind: 'pause' | 'result' | 'settings' | 'classes' | null = null;

  constructor(private root: HTMLElement) {
    root.append(this.box, this.loadBox);
    this.box.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const f = [...this.box.querySelectorAll<HTMLElement>('button:not(:disabled),input')];
      const i = f.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? i <= 0 : i === f.length - 1) {
        e.preventDefault();
        f[e.shiftKey ? f.length - 1 : 0]?.focus();
      }
    });
  }
  private open(kind: NonNullable<Overlays['kind']>, ...kids: Node[]): void {
    this.kind = kind;
    this.box.className = 'over';
    this.box.hidden = false;
    this.box.setAttribute('role', 'dialog');
    this.box.setAttribute('aria-modal', 'true');
    fill(this.box, ...kids);
    this.box.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }
  close(): void {
    this.kind = null;
    this.box.hidden = true;
    this.box.replaceChildren();
  }
  pause(a: {
    resume: () => void;
    settings: () => void;
    restart: (() => void) | null;
    loadout: (() => void) | null;
    quit: () => void;
  }): void {
    this.open(
      'pause',
      h(
        'div',
        { class: 'panel' },
        h('h1', null, t('paused')),
        h('button', { class: 'cta', onclick: a.resume }, t('resume')),
        a.loadout && h('button', { class: 'btn', onclick: a.loadout }, t('loadout')),
        h('button', { class: 'btn', onclick: a.settings }, t('settings')),
        a.restart && h('button', { class: 'btn', onclick: a.restart }, t('restart')),
        h('button', { class: 'btn', onclick: a.quit }, t('quit'))
      )
    );
  }
  /** Quick choice during a match. Keys 1 to 5 work as well. */
  classes(l: Loadout, pick: (i: number) => void, edit: () => void, back: () => void): void {
    this.open(
      'classes',
      h(
        'div',
        { class: 'panel wide' },
        h('h1', null, t('class_pick')),
        h(
          'div',
          { class: 'classlist' },
          ...l.classes.map((c, i) =>
            h(
              'button',
              { class: `btn${i === l.active ? ' lead' : ''}`, 'aria-current': i === l.active ? 'true' : undefined, onclick: () => pick(i) },
              h('span', { class: 'keycap' }, String(i + 1)),
              c.name,
              gunPicture(c.primary),
              gunPicture(c.secondary)
            )
          )
        ),
        h('button', { class: 'btn', onclick: edit }, t('class_edit')),
        h('button', { class: 'btn', onclick: back }, t('back'))
      )
    );
  }
  settings(body: HTMLElement, back: () => void): void {
    this.open(
      'settings',
      h(
        'div',
        { style: 'position:absolute;inset:0;background:rgb(20 32 43/.95);display:grid;grid-template-rows:auto 1fr;' },
        h(
          'div',
          { class: 'top' },
          h('h1', null, t('settings')),
          h('button', { class: 'btn', style: 'margin-left:auto', onclick: back }, t('back'))
        ),
        body
      )
    );
  }
  result(v: ResultView): void {
    const r = v.reward;
    this.open(
      'result',
      h(
        'div',
        { class: 'result' },
        h('div', null, h('h1', null, v.title), h('p', { style: 'font-size:19px;font-weight:600;margin-top:.4em' }, v.sub)),
        h(
          'div',
          { class: 'cols' },
          h('div', { class: 'scroll' }, table(v.head, v.rows)),
          r
            ? h(
                'ul',
                { class: 'num' },
                h('li', { style: 'font-size:28px;font-weight:800;color:var(--sodium)' }, t('earned', { n: r.xp })),
                r.levelsUp > 0 && h('li', null, t('level_up', { n: r.level })),
                ...v.goals.map((g) => h('li', null, t('goal_done', { name: g }))),
                ...r.camos.map((c) =>
                  h('li', null, t('camo_new', { name: WEAPON_DEFS[c.id].name.split(' ')[1], camo: tx(`camo_${c.tier}`) }))
                ),
                h('li', { class: 'facts' }, ...v.stats.flatMap(([k, x]) => [h('span', null, k), h('b', null, x)]))
              )
            : h('span', null)
        ),
        h('div', { class: 'acts' }, ...v.actions.map((a) => h('button', { class: a.lead ? 'cta' : 'btn', onclick: a.run }, a.label)))
      )
    );
  }
  loading(map: MapId | null): void {
    this.loadBox.hidden = !map;
    if (!map) return;
    this.loadBox.style.backgroundImage = map === 'custom' ? '' : `url(${thumb(map)})`;
    fill(
      this.loadBox,
      h('h1', null, tx(`map_${map}`)),
      h('p', { role: 'status', style: 'font-size:19px;font-weight:600' }, tx(`mapd_${map}`))
    );
  }
  toast(text: string, action?: { label: string; run: () => void }, ms = 5000): void {
    this.toastEl?.remove();
    const e = h('div', { class: 'toast', role: 'status' }, text, action && h('button', { onclick: action.run }, action.label));
    this.toastEl = e;
    this.root.append(e);
    if (ms) setTimeout(() => e.remove(), ms);
  }
}
