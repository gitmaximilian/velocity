import { goalDef, levelOf, OUTFITS, type Reward } from '../core/Progression';
import type { Loadout, Progress } from '../core/Storage';
import type { MapId } from '../core/types';
import { fmt, t, tx } from '../i18n';
import { fill, h } from './dom';
import { table, type BoardRow } from './Hud';
import { swatch } from './Classes';
import { gunPicture } from './icons';
import { goalRow, thumb } from './Menu';
import { builtCard, scrapCard, type NightResult } from './Night';

export interface ResultView {
  title: string;
  sub: string;
  tone: 'won' | 'lost' | '';
  /** State after the round. */
  progress: Progress;
  head: string[];
  rows: BoardRow[];
  reward: Reward | null;
  stats: [string, string][];
  /** Only after a night shift. */
  night?: NightResult | null;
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
    where: string;
    board: { head: string[]; rows: BoardRow[] };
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
        { class: 'break' },
        h('div', { class: 'title' }, h('h1', null, t('paused')), h('p', null, a.where)),
        h(
          'div',
          { class: 'picks' },
          h('button', { onclick: a.resume }, t('resume')),
          a.loadout && h('button', { onclick: a.loadout }, t('loadout')),
          h('button', { onclick: a.settings }, t('settings')),
          a.restart && h('button', { onclick: a.restart }, t('restart')),
          h('button', { onclick: a.quit }, t('quit'))
        ),
        h('div', { class: 'now scroll' }, table(a.board.head, a.board.rows))
      )
    );
  }
  /** Quick choice during a match. Keys 1 to 5 work as well. */
  classes(l: Loadout, skins: Progress['skins'], pick: (i: number) => void, edit: () => void, back: () => void): void {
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
              gunPicture(c.primary, skins[c.primary]),
              gunPicture(c.secondary, skins[c.secondary])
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
        { class: `result ${v.tone} ${v.night ? 'shiftend' : ''}` },
        h('div', { class: 'title' }, h('h1', null, v.title), h('p', null, v.sub)),
        h(
          'div',
          { class: 'cols' },
          v.night
            ? h(
                'div',
                { class: 'left' },
                builtCard(v.night),
                // Alone the table would only repeat the numbers on the right
                v.rows.length > 1 && h('div', { class: 'card scroll' }, table(v.head, v.rows))
              )
            : h('div', { class: 'left' }, h('div', { class: 'card scroll' }, table(v.head, v.rows)), r && this.next(v.progress)),
          r && this.gain(r, v)
        ),
        h('div', { class: 'acts' }, ...v.actions.map((a) => h('button', { class: a.lead ? 'cta' : 'btn', onclick: a.run }, a.label)))
      )
    );
  }
  /** What the round was worth, what it brought, and what is next. */
  private gain(r: Reward, v: ResultView): HTMLElement {
    const P = v.progress;
    const l = levelOf(P.xp);
    const news: (string | Node)[][] = [
      ...r.outfits.map((i) => [swatch(i), t('outfit_new', { name: tx(`outfit_${i}`) })]),
      ...r.records.map((k) => [t(`record_${k}`)]),
      ...r.goals.map((g) => [t('goal_done', { name: tx(`g_${g}`, { n: goalDef(g)?.need ?? 0 }) })]),
    ];
    return h(
      'div',
      { class: 'gain num scroll' },
      v.night && scrapCard(v.night),
      h(
        'div',
        { class: 'card' },
        h('p', { class: 'xp' }, t('earned', { n: fmt(r.xp) })),
        !v.night &&
          h('dl', null, ...r.parts.map(([k, n]) => h('div', null, h('dt', null, tx(`xp_${k}`, { n: r.series })), h('dd', null, fmt(n))))),
        h('div', { class: 'meter', style: `--v:${l.into / l.need}` }),
        h(
          'p',
          { class: 'lv' },
          h('span', null, t(r.levelsUp > 0 ? 'level_up' : 'level', { n: l.level })),
          h('span', null, t('xp_left', { n: fmt(l.need - l.into) }))
        ),
        h('ul', null, ...news.map((x) => h('li', null, ...x)))
      ),
      h('div', { class: 'tiles' }, ...v.stats.map(([k, x]) => h('div', null, h('b', null, x), h('span', null, k))))
    );
  }
  /** The tasks closest to done and the outfit that comes next. */
  private next(P: Progress): HTMLElement | false {
    const next = OUTFITS.findIndex((o) => o.level > levelOf(P.xp).level);
    const open = [...P.daily, ...P.weekly]
      .filter((g) => !g.done)
      .sort((a, b) => b.n / b.need - a.n / a.need)
      .slice(0, 2);
    return (
      (open.length > 0 || next > 0) &&
      h(
        'div',
        { class: 'card next num' },
        h('h2', null, t('up_next')),
        ...open.map(goalRow),
        next > 0 && h('p', { class: 'soon' }, swatch(next), t('outfit_soon', { name: tx(`outfit_${next}`), n: OUTFITS[next].level }))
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
