import type { Settings } from '../core/Storage';
import type { LethalId, StreakId, TacticalId, WeaponId } from '../core/types';
import { clock, fmt, lap, t, tx } from '../i18n';
import type { ModeState } from '../sim/events';
import { fill, h, toggle, Txt, Var } from './dom';
import { Radar, type Blip } from './Radar';

export interface HudFrame {
  hp: number;
  maxHp: number;
  lethal: { id: LethalId; n: number };
  tactical: { id: TacticalId; n: number };
  /** `k` is the way to the next one in 0..1, `n` how many wait. */
  streaks: { id: StreakId; k: number; n: number; key: string }[];
  /** Points since the last death. */
  run: number;
  weapon: WeaponId;
  other: WeaponId | null;
  /** Blinded by a flash, 0..1. */
  blind: number;
  jammed: boolean;
  evade: number;
  mag: number;
  cap: number;
  reserve: number;
  gun: string;
  tier: number;
  kmh: number;
  gap: number;
  crossOn: boolean;
  foe: boolean;
  scoped: boolean;
  points: number | null;
  fps: number | null;
}
export interface FeedHow {
  w: string;
  label: string;
  head: boolean;
  wall: boolean;
}
export interface Mark {
  id: string;
  cls: 'z' | 'mate' | 'foe' | 'ping' | 'down' | 'dmg' | 'dmg head';
  text: string;
  x: number;
  y: number;
  color?: string;
  alpha?: number;
}
export interface ScoreLine {
  a: number | string;
  b: number | string;
  ka: number;
  kb: number;
  sub?: string;
  zones?: { label: string; v: number; color: string; fill: string }[];
}
export interface Prompt {
  key: string;
  label: string;
  cost?: number;
  poor?: boolean;
  hold?: boolean;
  k: number;
}
export interface BoardRow {
  name: string;
  me: boolean;
  cells: (string | number)[];
  side?: 'a' | 'b';
}

/** In-match display. Values change the page only when they really changed. */
export class Hud {
  public readonly el: HTMLElement;
  public readonly radar = new Radar();
  private hp: Txt;
  private vHp: Var;
  private vit: HTMLElement;
  private nade: HTMLElement;
  private evade: HTMLElement;
  private ammoBox: HTMLElement;
  private mag: Txt;
  private res: Txt;
  private gun: Txt;
  private tier: Txt;
  private spd: Txt;
  private vSpd: Var;
  private cross: HTMLElement;
  private vGap: Var;
  private hitm: HTMLElement;
  private score: HTMLElement;
  private sa: Txt;
  private sb: Txt;
  private st: Txt;
  private vga: Var;
  private vgb: Var;
  private sub: HTMLElement;
  private subKey = '';
  private feedEl: HTMLElement;
  private medal: HTMLElement;
  private medalT = 0;
  private bannerEl: HTMLElement;
  private bannerT = 0;
  private bannerQ: { text: string; tone: string; sub?: string }[] = [];
  private count: Txt;
  private promptEl: HTMLElement;
  private promptKey = '';
  private vPrompt: Var;
  private deadEl: HTMLElement;
  private dirs: HTMLElement;
  private dirN = 0;
  private dirT = [0, 0, 0, 0, 0, 0];
  private dirA = [0, 0, 0, 0, 0, 0];
  private caps: HTMLElement;
  private marksEl: HTMLElement;
  private marks = new Map<string, HTMLElement>();
  private scope: HTMLElement;
  private fps: Txt;
  private chat: HTMLElement;
  private boardEl: HTMLElement;
  private runEl: HTMLElement;
  private runT: Txt;
  private runS: Txt;
  private runD: HTMLElement;
  private runDT = 0;
  private tipEl: HTMLElement;
  private tipKey = '';
  private job: HTMLElement;
  private jobT: Txt;
  private vJob: Var;
  private pts: Txt;
  private hitAnim: Animation | null = null;

  constructor(root: HTMLElement) {
    const b = () => h('b', { class: 'num' });
    const span = () => h('span', null);
    const [hp, mag, sa, sb] = [b(), b(), h('div', { class: 's a' }), h('div', { class: 's b' })];
    const [res, gun, tier, spd, time, count, fps] = [
      span(),
      span(),
      h('em', null),
      b(),
      h('div', { class: 't' }),
      h('div', { class: 'count' }),
      h('div', { class: 'fps num' }),
    ];
    const bar = h('div', { class: 'bar' }, h('i', null));
    this.nade = span();
    this.evade = span();
    const pts = h('span', { class: 'on num' });
    this.vit = h('div', { class: 'vit' }, hp, bar, h('div', { class: 'extra' }, pts, this.evade, this.nade));
    this.ammoBox = h('div', { class: 'ammo' }, h('div', { class: 'n' }, mag, res), h('div', { class: 'gun' }, gun, tier));
    const spdBox = h('div', { class: 'spd' }, spd, h('small', null, 'km/h'));
    this.cross = h('div', { class: 'cross' }, ...Array.from({ length: 5 }, () => h('i', null)));
    this.hitm = h('div', { class: 'hitm' }, ...Array.from({ length: 4 }, () => h('i', null)));
    const ga = h('div', { class: 'g a' }, h('i', null));
    const gb = h('div', { class: 'g b' }, h('i', null));
    this.sub = h('div', { class: 'sub' });
    this.score = h('div', { class: 'score' }, sa, time, sb, ga, h('span', null), gb, this.sub);
    this.feedEl = h('div', { class: 'feed' });
    this.medal = h('div', { class: 'medal' });
    this.bannerEl = h('div', { class: 'banner', role: 'status' });
    const pfill = h('i', { class: 'fill' });
    this.promptEl = h('div', { class: 'prompt', hidden: true });
    this.promptEl.append(pfill);
    this.vPrompt = new Var(pfill, '--v');
    this.deadEl = h('div', { class: 'dead', hidden: true });
    this.dirs = h('div', { class: 'hurtdir' }, ...Array.from({ length: 6 }, () => h('i', null)));
    this.caps = h('div', { class: 'caps' });
    this.marksEl = h('div', { class: 'marks' });
    this.scope = h('div', { class: 'scope', hidden: true });
    this.chat = h('div', { class: 'chat' });
    this.boardEl = h('div', { class: 'board', hidden: true });
    const rt = b();
    const rs = span();
    this.runD = h('span', null);
    this.runEl = h('div', { class: 'run', hidden: true }, rt, rs, h('br', null), this.runD);
    this.tipEl = h('div', { class: 'tip', hidden: true });
    const jt = h('div', null);
    const jm = h('div', { class: 'meter' });
    this.job = h('div', { class: 'job', hidden: true }, jt, jm);
    this.el = h(
      'div',
      { class: 'hud', hidden: true },
      this.scope,
      this.marksEl,
      this.dirs,
      this.cross,
      this.hitm,
      this.vit,
      this.ammoBox,
      spdBox,
      this.score,
      h('div', { class: 'radar' }, this.radar.canvas, this.job),
      this.feedEl,
      this.medal,
      this.bannerEl,
      count,
      this.promptEl,
      this.deadEl,
      this.caps,
      this.chat,
      this.runEl,
      this.tipEl,
      this.boardEl,
      fps
    );
    root.append(this.el);
    this.hp = new Txt(hp);
    this.vHp = new Var(bar, '--v');
    this.mag = new Txt(mag);
    this.res = new Txt(res);
    this.gun = new Txt(gun);
    this.tier = new Txt(tier);
    this.spd = new Txt(spd);
    this.vSpd = new Var(spdBox, '--k', '', 0.01);
    this.vGap = new Var(this.cross, '--gap', 'px', 0.4);
    this.sa = new Txt(sa);
    this.sb = new Txt(sb);
    this.st = new Txt(time);
    this.vga = new Var(ga, '--v');
    this.vgb = new Var(gb, '--v');
    this.count = new Txt(count);
    this.fps = new Txt(fps);
    this.runT = new Txt(rt);
    this.runS = new Txt(rs);
    this.jobT = new Txt(jt);
    this.vJob = new Var(jm, '--v');
    this.pts = new Txt(pts);
  }

  apply(s: Settings): void {
    this.cross.className = `cross ${s.crosshair}`;
  }
  show(on: boolean): void {
    this.el.hidden = !on;
  }
  reset(): void {
    for (const e of [this.feedEl, this.medal, this.bannerEl, this.caps, this.chat, this.marksEl]) e.replaceChildren();
    this.marks.clear();
    this.bannerQ = [];
    this.bannerT = this.medalT = 0;
    this.dead(null);
    this.prompt(null);
    this.board(null);
    this.tip(null);
    this.runEl.hidden = true;
    this.score.hidden = false;
    this.score.classList.remove('solo');
    this.subKey = '';
    this.sub.replaceChildren();
    this.job.hidden = true;
    this.count.set('');
    this.dirT.fill(0);
  }

  frame(f: HudFrame, yaw: number, dt: number): void {
    const hp = Math.max(0, Math.ceil(f.hp));
    this.hp.set(String(hp));
    this.vHp.set(hp / f.maxHp);
    toggle(this.el, 'out', hp === 0);
    toggle(this.vit, 'low', hp <= f.maxHp * 0.35);
    if (this.nade.textContent !== `${tx(`t_${f.lethal.id}`)} ${f.lethal.n}`)
      this.nade.textContent = `${tx(`t_${f.lethal.id}`)} ${f.lethal.n}`;
    toggle(this.nade, 'on', f.lethal.n > 0);
    if (!this.evade.textContent) this.evade.textContent = t('k_evade');
    toggle(this.evade, 'on', f.evade >= 1);
    this.pts.set(f.points === null ? '' : t('cost', { n: fmt(f.points) }));
    this.mag.set(String(f.mag));
    this.res.set(Number.isFinite(f.reserve) ? String(f.reserve) : '');
    toggle(this.ammoBox, 'low', f.mag <= f.cap * 0.25);
    this.gun.set(f.gun);
    this.tier.set(f.tier ? ` +${f.tier}` : '');
    this.spd.set(String(Math.round(f.kmh)));
    this.vSpd.set(Math.min(1, f.kmh / 55));
    this.vGap.set(f.gap);
    this.cross.hidden = !f.crossOn;
    toggle(this.cross, 'foe', f.foe);
    this.scope.hidden = !f.scoped;
    this.fps.set(f.fps === null ? '' : `${Math.round(f.fps)}`);

    this.medalT -= dt;
    if (this.medalT < 0 && this.medal.firstChild) this.medal.replaceChildren();
    this.bannerT -= dt;
    if (this.bannerT < 0) {
      const n = this.bannerQ.shift();
      if (n) {
        this.bannerEl.className = `banner ${n.tone}`;
        fill(this.bannerEl, h('b', null, n.text), n.sub && h('span', null, n.sub));
        this.bannerT = this.bannerQ.length ? 1.2 : 2.2;
      } else if (this.bannerEl.firstChild) this.bannerEl.replaceChildren();
    }
    this.runDT -= dt;
    if (this.runDT < 0 && this.runD.textContent) this.runD.textContent = '';
    for (let i = 0; i < 6; i++) {
      if (this.dirT[i] <= 0) continue;
      this.dirT[i] -= dt;
      const e = this.dirs.children[i] as HTMLElement;
      e.style.opacity = String(Math.max(0, Math.min(1, this.dirT[i])));
      e.style.transform = `rotate(${yaw - this.dirA[i]}rad)`;
    }
  }

  hit(kind: 'body' | 'head' | 'kill'): void {
    this.hitm.className = `hitm ${kind}`;
    this.hitAnim?.cancel();
    this.hitAnim = this.hitm.animate(
      [
        { opacity: 1, transform: `scale(${kind === 'kill' ? 1.5 : 1.15})` },
        { opacity: 1, transform: 'scale(1)', offset: 0.35 },
        { opacity: 0 },
      ],
      { duration: kind === 'kill' ? 420 : 210 }
    );
  }
  /** `angle` is the world direction the damage came from. */
  hurt(angle: number): void {
    const i = this.dirN++ % 6;
    this.dirA[i] = angle;
    this.dirT[i] = 1.2;
  }
  kill(title: string, points: string, medals: string[]): void {
    fill(this.medal, h('p', null, title), h('p', { class: 'pts' }, points), ...medals.map((m) => h('p', null, m)));
    this.medalT = 1.7;
  }
  /** `how.w` is a weapon id or a cause such as `melee`, `airstrike`, `frag`. */
  feed(a: { name: string; cls: string } | null, how: FeedHow, b: { name: string; cls: string }): void {
    const p = h('p', null, a && h('span', { class: a.cls }, a.name), h('i', null, how.label), h('span', { class: b.cls }, b.name));
    this.feedEl.append(p);
    while (this.feedEl.children.length > 5) this.feedEl.firstChild!.remove();
    setTimeout(() => p.remove(), 5200);
  }
  banner(text: string, tone: 'good' | 'bad' | '' = '', sub?: string): void {
    if (this.bannerQ.length < 3) this.bannerQ.push({ text, tone, sub });
    if (this.bannerT > 1) this.bannerT = 0.9;
  }
  countdown(v: string): void {
    this.count.set(v);
  }
  prompt(p: Prompt | null): void {
    const key = p ? `${p.key}|${p.label}|${p.cost}|${p.poor}` : '';
    if (key !== this.promptKey) {
      this.promptKey = key;
      this.promptEl.hidden = !p;
      if (p) {
        const f = this.promptEl.querySelector('.fill')!;
        fill(
          this.promptEl,
          h('span', { class: 'keycap' }, p.key),
          p.hold && h('span', { class: 'muted' }, t('hold_key')),
          h('span', null, p.label),
          p.cost ? h('em', null, t('cost', { n: fmt(p.cost) })) : null,
          f
        );
        toggle(this.promptEl, 'poor', !!p.poor);
      }
    }
    this.vPrompt.set(p?.k ?? 0);
  }
  dead(v: { title: string; line: string } | null): void {
    this.deadEl.hidden = !v;
    if (v && this.deadEl.textContent !== v.title + v.line) fill(this.deadEl, h('b', null, v.title), h('span', null, v.line));
  }
  caption(text: string): void {
    const p = h('p', null, text);
    this.caps.append(p);
    while (this.caps.children.length > 3) this.caps.firstChild!.remove();
    setTimeout(() => p.remove(), 1700);
  }
  say(name: string, text: string): void {
    const p = h('p', null, h('b', null, `${name}: `), text);
    this.chat.append(p);
    while (this.chat.children.length > 4) this.chat.firstChild!.remove();
    setTimeout(() => p.remove(), 6000);
  }

  scoreLine(s: ScoreLine | null, st: ModeState): void {
    this.score.hidden = !s;
    this.st.set(st.timeLeft > 0 ? clock(st.timeLeft) : '');
    if (!s) return;
    this.sa.set(String(s.a));
    this.sb.set(String(s.b));
    this.vga.set(s.ka);
    this.vgb.set(s.kb);
    const key = (s.sub ?? '') + (s.zones?.map((z) => z.label + z.v.toFixed(2) + z.color + z.fill).join() ?? '');
    if (key === this.subKey) return;
    this.subKey = key;
    fill(
      this.sub,
      s.sub ?? null,
      ...(s.zones ?? []).map((z) =>
        h('span', { class: 'zone', style: `--v:${z.v};--zc:${z.color};--fill:${z.fill}` }, h('b', null, z.label))
      )
    );
  }
  /** Night shift: the round in the middle, everything else below. */
  night(round: string, sub: string): void {
    this.score.hidden = false;
    this.score.classList.add('solo');
    this.st.set(round);
    if (sub === this.subKey) return;
    this.subKey = sub;
    fill(this.sub, sub);
  }
  objective(text: string | null, k: number): void {
    this.job.hidden = !text;
    if (text) this.jobT.set(text);
    this.vJob.set(k);
    toggle(this.job, 'bare', k <= 0);
  }
  runInfo(time: number | null, line: string): void {
    this.runEl.hidden = time === null;
    if (time === null) return;
    this.runT.set(lap(time));
    this.runS.set(line);
  }
  split(d: number): void {
    this.runD.className = d > 0 ? 'plus' : 'minus';
    this.runD.textContent = `${d > 0 ? '+' : '−'}${fmt(Math.abs(d), 2)}`;
    this.runDT = 1.8;
  }
  tip(v: { text: string; keys: string[] } | null): void {
    const key = v ? v.text + v.keys.join() : '';
    if (key === this.tipKey) return;
    this.tipKey = key;
    this.tipEl.hidden = !v;
    if (v)
      fill(
        this.tipEl,
        h('b', null, v.text),
        h(
          'p',
          { style: 'margin-top:.6em;display:flex;gap:.4em;justify-content:center' },
          ...v.keys.map((k) => h('span', { class: 'keycap' }, k))
        )
      );
  }
  board(v: { title: string; head: string[]; rows: BoardRow[] } | null): void {
    this.boardEl.hidden = !v;
    if (v) fill(this.boardEl, h('h2', null, v.title), table(v.head, v.rows));
  }

  /** Labels pinned to places in the world. */
  setMarks(list: Mark[]): void {
    const keep = new Set<string>();
    for (const m of list) {
      keep.add(m.id);
      let e = this.marks.get(m.id);
      if (!e) {
        e = h('div', null, h('span', null));
        this.marks.set(m.id, e);
        this.marksEl.append(e);
      }
      if (e.className !== m.cls) e.className = m.cls;
      const s = e.firstChild as HTMLElement;
      if (s.textContent !== m.text) s.textContent = m.text;
      e.style.transform = `translate3d(${m.x.toFixed(1)}px,${m.y.toFixed(1)}px,0) translate(-50%,-50%)`;
      e.style.opacity = String(m.alpha ?? 1);
      if (m.color) e.style.setProperty('--c', m.color);
    }
    for (const [id, e] of this.marks)
      if (!keep.has(id)) {
        e.remove();
        this.marks.delete(id);
      }
  }
  drawRadar(x: number, z: number, yaw: number, blips: Blip[], colors: { ally: string; foe: string }): void {
    this.radar.draw(x, z, yaw, blips, colors);
  }
}

export function table(head: string[], rows: BoardRow[]): HTMLElement {
  return h(
    'table',
    { class: 'tbl num' },
    h('thead', null, h('tr', null, ...head.map((x) => h('th', null, x)))),
    h(
      'tbody',
      null,
      ...rows.map((r) =>
        h('tr', { class: r.me ? 'me' : (r.side ?? '') }, h('td', null, r.name), ...r.cells.map((c) => h('td', null, String(c))))
      )
    )
  );
}
