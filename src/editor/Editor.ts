import { h, fill } from '../ui/dom';
import { t, tx } from '../i18n';
import { clamp } from '../core/Rng';
import { cleanName } from '../core/Storage';
import type { Stage } from '../view/Stage';
import {
  MATERIALS,
  MAX_ITEMS,
  loadDraft,
  parseMap,
  problems,
  publish,
  saveDraft,
  starter,
  toDefinition,
  type EdItem,
  type EdKind,
  type EdMap,
  type EdMaterial,
} from '../maps/custom';

type Tool = EdKind | 'select';
const TOOLS: Tool[] = ['select', 'block', 'ramp', 'crate', 'glass', 'tree', 'pad', 'spawnA', 'spawnB', 'zone'];
const SIZED = new Set<EdKind>(['block', 'ramp', 'crate', 'glass']);
const FILL: Record<EdMaterial, string> = {
  concrete: '#8d979f',
  brick: '#a55a45',
  timber: '#a47a4c',
  steel: '#6f7d89',
  arch_white: '#dfe3e4',
  sand: '#cdb98f',
  charcoal: '#3b454e',
  signal_glut: '#ff4b1f',
  grass: '#5f8a4c',
};
const STEP = 0.5;
const snap = (v: number, s = STEP) => Math.round(v / s) * s;

interface Deps {
  stage: Stage;
  close: () => void;
  test: () => void;
}
type Drag =
  | { kind: 'pan'; x: number; y: number }
  | { kind: 'make'; i: EdItem; x: number; z: number }
  | { kind: 'move'; dx: number; dz: number; moved: boolean }
  | { kind: 'size'; cx: number; cz: number; moved: boolean };

/** Plan view on the left, the real map on the right. */
export class Editor {
  private map: EdMap = loadDraft();
  private tool: Tool = 'select';
  private sel: EdItem | null = null;
  private undo: string[] = [];
  private drag: Drag | null = null;
  private zoom = 0;
  private cx = 0;
  private cz = 0;
  private stale = 0;
  private time = 0;
  private dirty = true;
  private readonly el: HTMLElement;
  private readonly cv = h('canvas', { tabindex: 0, 'aria-label': t('ed_hint') });
  private readonly tools = h('div', { class: 'ed-tools', role: 'radiogroup' });
  private readonly side = h('div', { class: 'ed-props' });
  private readonly state = h('div', { class: 'ed-state', role: 'status' });
  private readonly view = h('div', { class: 'ed-view' });
  private readonly name = h('input', { class: 'ed-name', maxlength: 16, 'aria-label': t('ed_name'), value: this.map.name });

  constructor(
    root: HTMLElement,
    private d: Deps
  ) {
    this.name.addEventListener('change', () => {
      this.map.name = cleanName(this.name.value, 'Arena');
      this.name.value = this.map.name;
      this.save();
    });
    this.el = h(
      'div',
      { class: 'editor' },
      h(
        'header',
        null,
        h('button', { class: 'btn', onclick: () => this.close() }, t('back')),
        this.name,
        h('button', { class: 'btn', onclick: () => this.back() }, t('ed_undo')),
        h('button', { class: 'btn', onclick: () => this.set(starter()) }, t('ed_new')),
        h('button', { class: 'btn', onclick: () => this.pickFile() }, t('ed_import')),
        h('button', { class: 'btn', onclick: () => this.export() }, t('ed_export')),
        h('button', { class: 'btn lead', onclick: () => this.test() }, t('ed_test'))
      ),
      this.tools,
      h('div', { class: 'ed-plan' }, this.cv, h('p', null, t('ed_hint'))),
      h('aside', null, this.view, this.state, this.side)
    );
    root.append(this.el);
    this.cv.addEventListener('pointerdown', (e) => this.down(e));
    this.cv.addEventListener('pointermove', (e) => this.move(e));
    this.cv.addEventListener('pointerup', () => this.up());
    this.cv.addEventListener('pointercancel', () => this.up());
    this.cv.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const [x, z] = this.at(e);
        this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.0015), 4, 90);
        const [x2, z2] = this.at(e);
        this.cx += x - x2;
        this.cz += z - z2;
        this.dirty = true;
      },
      { passive: false }
    );
    addEventListener('keydown', this.key, true);
    addEventListener('resize', this.fit);
    this.renderTools();
    this.fit();
    this.changed(true);
  }

  // ---- frame -----------------------------------------------------------------------

  frame(dt: number): void {
    this.time += dt;
    if (this.stale > 0 && (this.stale -= dt) <= 0) this.build();
    if (this.dirty) {
      this.dirty = false;
      this.draw();
    }
    const cam = this.d.stage.camera;
    const r = this.view.getBoundingClientRect();
    const a = this.time * 0.12;
    const far = Math.max(this.map.w, this.map.d) * 0.95 * Math.max(1, (r.height / Math.max(1, r.width)) * 1.3);
    cam.position.set(Math.sin(a) * far * 0.8, far * 0.62, Math.cos(a) * far * 0.8);
    cam.lookAt(0, 1, 0);
    // The picture belongs in the frame at the top right
    cam.fov = clamp((innerHeight / Math.max(1, r.height)) * 42, 42, 120);
    cam.setViewOffset(
      innerWidth,
      innerHeight,
      innerWidth / 2 - (r.left + r.width / 2),
      innerHeight / 2 - (r.top + r.height / 2),
      innerWidth,
      innerHeight
    );
    this.d.stage.draw(dt);
  }
  private build(): void {
    this.d.stage.load(toDefinition(this.map), 'day');
    const p = problems(this.map);
    fill(
      this.state,
      h('b', { class: p.length ? 'bad' : 'good' }, p.length ? t('ed_problems') : t('ed_ok')),
      ...p.map((x) => h('p', null, tx(x.key, { n: x.n })))
    );
  }
  private fit = (): void => {
    const r = this.cv.parentElement!.getBoundingClientRect();
    const k = Math.min(2, devicePixelRatio);
    this.cv.width = Math.round(r.width * k);
    this.cv.height = Math.round(r.height * k);
    if (!this.zoom) this.zoom = clamp(Math.min(r.width / (this.map.w + 6), r.height / (this.map.d + 6)), 4, 90);
    this.dirty = true;
  };

  // ---- editing ----------------------------------------------------------------------

  private keep(): void {
    this.undo.push(JSON.stringify(this.map));
    if (this.undo.length > 60) this.undo.shift();
  }
  private back(): void {
    const u = this.undo.pop();
    if (!u) return;
    this.map = JSON.parse(u) as EdMap;
    this.sel = null;
    this.name.value = this.map.name;
    this.changed(true);
  }
  private set(m: EdMap): void {
    this.keep();
    this.map = m;
    this.sel = null;
    this.name.value = m.name;
    this.zoom = 0;
    this.cx = this.cz = 0;
    this.fit();
    this.changed(true);
  }
  private save(): void {
    saveDraft(this.map);
  }
  private changed(panel: boolean): void {
    this.dirty = true;
    this.stale = 0.18;
    this.save();
    if (panel) this.renderSide();
  }
  private select(i: EdItem | null): void {
    this.sel = i;
    this.dirty = true;
    this.renderSide();
  }
  private remove(): void {
    if (!this.sel) return;
    this.keep();
    this.map.items = this.map.items.filter((i) => i !== this.sel);
    this.sel = null;
    this.changed(true);
  }
  private topAt(x: number, z: number): number {
    let y = 0;
    for (const i of this.map.items)
      if ((i.k === 'block' || i.k === 'crate') && Math.abs(x - i.x) < i.w / 2 && Math.abs(z - i.z) < i.d / 2) y = Math.max(y, i.y + i.h);
    return y;
  }
  private limit(i: EdItem): void {
    i.x = clamp(i.x, -this.map.w / 2, this.map.w / 2);
    i.z = clamp(i.z, -this.map.d / 2, this.map.d / 2);
  }
  private at(e: { offsetX: number; offsetY: number }): [number, number] {
    return [(e.offsetX - this.cv.clientWidth / 2) / this.zoom + this.cx, (e.offsetY - this.cv.clientHeight / 2) / this.zoom + this.cz];
  }
  private hit(x: number, z: number): EdItem | null {
    const pad = 7 / this.zoom;
    const list = [...this.map.items].sort((a, b) => Number(SIZED.has(a.k)) - Number(SIZED.has(b.k)) || b.y + b.h - a.y - a.h);
    return (
      list.find((i) => {
        const [w, d] = SIZED.has(i.k) ? [i.w, i.d] : [1.6, 1.6];
        return Math.abs(x - i.x) < w / 2 + pad * 0.4 && Math.abs(z - i.z) < d / 2 + pad * 0.4;
      }) ?? null
    );
  }

  private down(e: PointerEvent): void {
    this.cv.setPointerCapture(e.pointerId);
    this.cv.focus();
    const [x, z] = this.at(e);
    if (e.button !== 0) {
      this.drag = { kind: 'pan', x: e.clientX, y: e.clientY };
      return;
    }
    if (this.tool === 'select') {
      const s = this.sel;
      if (s && SIZED.has(s.k)) {
        for (const a of [-1, 1])
          for (const b of [-1, 1]) {
            if (Math.hypot(x - (s.x + (a * s.w) / 2), z - (s.z + (b * s.d) / 2)) * this.zoom > 13) continue;
            this.keep();
            this.drag = { kind: 'size', cx: s.x - (a * s.w) / 2, cz: s.z - (b * s.d) / 2, moved: false };
            return;
          }
      }
      const i = this.hit(x, z);
      this.select(i);
      if (i) {
        this.keep();
        this.drag = { kind: 'move', dx: i.x - x, dz: i.z - z, moved: false };
      } else this.drag = { kind: 'pan', x: e.clientX, y: e.clientY };
      return;
    }
    if (this.map.items.length >= MAX_ITEMS) return;
    this.keep();
    const k = this.tool;
    const sx = snap(x);
    const sz = snap(z);
    const base = { k, x: sx, z: sz, r: 0, m: 'concrete' as EdMaterial };
    const i: EdItem = SIZED.has(k)
      ? { ...base, y: 0, w: STEP, d: STEP, h: k === 'crate' ? 1.15 : 2.4, m: k === 'ramp' ? 'timber' : 'concrete' }
      : { ...base, y: k === 'tree' ? 0 : this.topAt(x, z), w: 1, d: 1, h: k === 'tree' ? 6 : 1 };
    this.limit(i);
    this.map.items.push(i);
    this.sel = i;
    if (SIZED.has(k)) this.drag = { kind: 'make', i, x: sx, z: sz };
    this.changed(true);
  }
  private span(i: EdItem, ax: number, az: number, x: number, z: number): void {
    const thin = i.k === 'glass' ? 0.12 : STEP;
    const w = Math.abs(snap(x) - ax);
    const d = Math.abs(snap(z) - az);
    i.w = Math.max(thin, w);
    i.d = Math.max(thin, d);
    i.x = ax + (Math.sign(x - ax) || 1) * (w / 2);
    i.z = az + (Math.sign(z - az) || 1) * (d / 2);
  }
  private move(e: PointerEvent): void {
    const g = this.drag;
    if (!g) return;
    const [x, z] = this.at(e);
    if (g.kind === 'pan') {
      this.cx = clamp(this.cx - (e.clientX - g.x) / this.zoom, -60, 60);
      this.cz = clamp(this.cz - (e.clientY - g.y) / this.zoom, -60, 60);
      g.x = e.clientX;
      g.y = e.clientY;
      this.dirty = true;
      return;
    }
    if (g.kind === 'make') this.span(g.i, g.x, g.z, x, z);
    else if (g.kind === 'size') {
      g.moved = true;
      this.span(this.sel!, g.cx, g.cz, x, z);
    } else {
      const s = this.sel!;
      const nx = snap(x + g.dx);
      const nz = snap(z + g.dz);
      if (nx === s.x && nz === s.z) return;
      g.moved = true;
      s.x = nx;
      s.z = nz;
      this.limit(s);
      if (!SIZED.has(s.k) && s.k !== 'tree') s.y = this.topAt(s.x, s.z);
    }
    this.changed(false);
  }
  private up(): void {
    const g = this.drag;
    this.drag = null;
    if (!g || g.kind === 'pan') return;
    if (g.kind === 'make' && g.i.w * g.i.d < 0.3 && g.i.k !== 'glass') {
      // A click without dragging gives a useful size
      g.i.w = g.i.k === 'ramp' ? 5 : 2;
      g.i.d = g.i.k === 'ramp' ? 3 : 2;
      g.i.x = g.x;
      g.i.z = g.z;
    } else if (g.kind === 'make' && g.i.k === 'glass' && Math.max(g.i.w, g.i.d) < 0.4) {
      g.i.w = 3;
      g.i.x = g.x;
      g.i.z = g.z;
    }
    if (g.kind === 'make' && g.i.k === 'ramp' && g.i.d > g.i.w) g.i.r = 1;
    if ((g.kind === 'move' || g.kind === 'size') && !g.moved) this.undo.pop();
    else this.changed(true);
  }
  private key = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    const mod = e.metaKey || e.ctrlKey;
    const s = this.sel;
    const step = e.shiftKey ? 2 : STEP;
    const nudge: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    if (mod && e.key.toLowerCase() === 'z') this.back();
    else if (mod && e.key.toLowerCase() === 'd' && s) {
      this.keep();
      const c = { ...s, x: s.x + 1, z: s.z + 1 };
      this.map.items.push(c);
      this.sel = c;
      this.changed(true);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && s) this.remove();
    else if (e.key === 'Escape') this.pickTool('select');
    else if (s && nudge[e.key] && document.activeElement === this.cv) {
      this.keep();
      s.x += nudge[e.key][0];
      s.z += nudge[e.key][1];
      this.limit(s);
      this.changed(false);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  // ---- files --------------------------------------------------------------------------

  private export(): void {
    const a = h('a', {
      href: URL.createObjectURL(new Blob([JSON.stringify(this.map)], { type: 'application/json' })),
      download: `${this.map.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'map'}.velocity.json`,
    });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  private pickFile(): void {
    const f = h('input', { type: 'file', accept: '.json,application/json' });
    f.onchange = async () => {
      const file = f.files?.[0];
      let m: EdMap | null = null;
      if (file && file.size < 400_000) {
        try {
          m = parseMap(JSON.parse(await file.text()));
        } catch {
          m = null;
        }
      }
      if (m) this.set(m);
      else fill(this.state, h('b', { class: 'bad' }, t('ed_bad')));
    };
    f.click();
  }
  private test(): void {
    if (problems(this.map).length) {
      this.build();
      return;
    }
    publish(this.map);
    this.leave();
    this.d.test();
  }
  private close(): void {
    this.save();
    this.leave();
    this.d.close();
  }
  private leave(): void {
    removeEventListener('keydown', this.key, true);
    removeEventListener('resize', this.fit);
    this.d.stage.camera.clearViewOffset();
    this.el.remove();
  }

  // ---- panels ---------------------------------------------------------------------------

  private pickTool(k: Tool): void {
    this.tool = k;
    if (k !== 'select') this.sel = null;
    this.cv.style.cursor = k === 'select' ? 'default' : 'crosshair';
    this.renderTools();
    this.renderSide();
    this.dirty = true;
  }
  private renderTools(): void {
    fill(
      this.tools,
      ...TOOLS.map((k) =>
        h('button', { role: 'radio', 'aria-checked': String(k === this.tool), onclick: () => this.pickTool(k) }, tx(`ed_t_${k}`))
      )
    );
  }
  private number(label: string, v: number, min: number, max: number, step: number, set: (v: number) => void): HTMLElement {
    const i = h('input', { type: 'number', min, max, step, value: v });
    i.addEventListener('change', () => {
      const n = clamp(Number(i.value.replace(',', '.')) || min, min, max);
      i.value = String(n);
      this.keep();
      set(n);
      this.changed(false);
    });
    return h('label', null, h('span', null, label), i);
  }
  private materials(now: EdMaterial, set: (m: EdMaterial) => void): HTMLElement {
    return h(
      'div',
      { class: 'ed-mats', role: 'radiogroup', 'aria-label': t('ed_material') },
      ...MATERIALS.map((m) =>
        h('button', {
          role: 'radio',
          'aria-checked': String(m === now),
          'aria-label': tx(`mat_${m}`),
          title: tx(`mat_${m}`),
          style: `background:${FILL[m]}`,
          onclick: () => {
            this.keep();
            set(m);
            this.changed(true);
          },
        })
      )
    );
  }
  private renderSide(): void {
    const s = this.sel;
    if (!s) {
      const m = this.map;
      fill(
        this.side,
        h('h3', null, t('ed_size')),
        this.number(t('ed_width'), m.w, 24, 96, 2, (v) => (m.w = v)),
        this.number(t('ed_depth'), m.d, 24, 96, 2, (v) => (m.d = v)),
        this.materials(m.floor, (x) => (m.floor = x))
      );
      return;
    }
    const kids: HTMLElement[] = [h('h3', null, tx(`ed_t_${s.k}`))];
    if (SIZED.has(s.k)) {
      kids.push(
        this.number(t('ed_width'), s.w, 0.1, 60, 0.5, (v) => (s.w = v)),
        this.number(t('ed_depth'), s.d, 0.1, 60, 0.5, (v) => (s.d = v)),
        this.number(t('ed_height'), s.h, 0.2, 14, 0.2, (v) => (s.h = v))
      );
    } else if (s.k === 'tree') kids.push(this.number(t('ed_height'), s.h, 3, 9, 0.5, (v) => (s.h = v)));
    if (s.k !== 'tree') kids.push(this.number(t('ed_base'), s.y, 0, 14, 0.2, (v) => (s.y = v)));
    if (s.k === 'ramp') {
      kids.push(
        h(
          'button',
          {
            class: 'btn',
            onclick: () => {
              this.keep();
              // Quarter turn: footprint and direction together. Right, down, left, up
              s.r = [1, 2, 3, 0][s.r];
              [s.w, s.d] = [s.d, s.w];
              this.changed(true);
            },
          },
          t('ed_turn')
        )
      );
    }
    if (s.k === 'block' || s.k === 'ramp') kids.push(this.materials(s.m, (x) => (s.m = x)));
    kids.push(h('button', { class: 'btn', onclick: () => this.remove() }, t('ed_delete')));
    fill(this.side, ...kids);
  }

  private draw(): void {
    const c = this.cv.getContext('2d')!;
    const k = this.cv.width / Math.max(1, this.cv.clientWidth);
    const z = this.zoom * k;
    const X = (x: number) => (x - this.cx) * z + this.cv.width / 2;
    const Z = (y: number) => (y - this.cz) * z + this.cv.height / 2;
    const { w, d } = this.map;
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    c.fillStyle = '#22323f';
    c.fillRect(X(-w / 2), Z(-d / 2), w * z, d * z);
    c.lineWidth = 1;
    for (let g = Math.ceil(-w / 2 / 2) * 2; g <= w / 2; g += 2) {
      c.strokeStyle = g % 10 ? 'rgb(245 247 248 / 0.05)' : 'rgb(245 247 248 / 0.16)';
      c.beginPath();
      c.moveTo(X(g), Z(-d / 2));
      c.lineTo(X(g), Z(d / 2));
      c.stroke();
    }
    for (let g = Math.ceil(-d / 2 / 2) * 2; g <= d / 2; g += 2) {
      c.strokeStyle = g % 10 ? 'rgb(245 247 248 / 0.05)' : 'rgb(245 247 248 / 0.16)';
      c.beginPath();
      c.moveTo(X(-w / 2), Z(g));
      c.lineTo(X(w / 2), Z(g));
      c.stroke();
    }
    c.strokeStyle = '#f5f7f8';
    c.lineWidth = 2 * k;
    c.strokeRect(X(-w / 2), Z(-d / 2), w * z, d * z);
    const items = [...this.map.items].sort((a, b) => Number(!SIZED.has(a.k)) - Number(!SIZED.has(b.k)) || a.y + a.h - b.y - b.h);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const i of items) {
      const x = X(i.x);
      const y = Z(i.z);
      if (SIZED.has(i.k)) {
        c.fillStyle = i.k === 'glass' ? 'rgb(160 210 235 / 0.75)' : i.k === 'crate' ? '#b98a54' : FILL[i.m];
        const pw = Math.max(i.w * z, 3 * k);
        const pd = Math.max(i.d * z, 3 * k);
        c.fillRect(x - pw / 2, y - pd / 2, pw, pd);
        c.strokeStyle = 'rgb(12 20 28 / 0.55)';
        c.lineWidth = k;
        c.strokeRect(x - pw / 2, y - pd / 2, pw, pd);
        if (i.k === 'ramp') {
          // Arrow points uphill
          const [dx, dy] = [
            [1, 0],
            [0, 1],
            [-1, 0],
            [0, -1],
          ][i.r];
          const l = Math.min(pw, pd) * 0.3;
          c.strokeStyle = '#14202b';
          c.lineWidth = 2.5 * k;
          c.beginPath();
          c.moveTo(x - dx * l - dy * l * 0.7, y - dy * l - dx * l * 0.7);
          c.lineTo(x + dx * l * 0.5, y + dy * l * 0.5);
          c.lineTo(x - dx * l + dy * l * 0.7, y - dy * l + dx * l * 0.7);
          c.stroke();
        } else if (i.k !== 'glass' && Math.min(pw, pd) > 26 * k) {
          c.fillStyle = i.m === 'charcoal' ? '#f5f7f8' : '#14202b';
          c.font = `600 ${12 * k}px "Archivo Variable", sans-serif`;
          c.fillText(`${(i.y + i.h).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1 })} m`, x, y);
        }
      } else {
        const r = (i.k === 'zone' ? 13 : 10) * k;
        c.fillStyle = { tree: '#3f7a45', pad: '#ffc21a', spawnA: '#4f78ff', spawnB: '#ff4b1f', zone: '#f5f7f8' }[i.k as 'tree'];
        c.beginPath();
        if (i.k === 'spawnA') {
          c.moveTo(x, y - r);
          c.lineTo(x + r * 0.85, y + r * 0.7);
          c.lineTo(x - r * 0.85, y + r * 0.7);
        } else if (i.k === 'spawnB' || i.k === 'zone') c.rect(x - r * 0.75, y - r * 0.75, r * 1.5, r * 1.5);
        else c.arc(x, y, r, 0, 7);
        c.fill();
        if (i.k === 'zone') {
          c.fillStyle = '#14202b';
          c.font = `800 ${14 * k}px "Archivo Variable", sans-serif`;
          c.fillText('ABC'[this.map.items.filter((o) => o.k === 'zone').indexOf(i)] ?? '?', x, y + k);
        }
      }
      if (i === this.sel) {
        const [pw, pd] = SIZED.has(i.k) ? [i.w * z, i.d * z] : [30 * k, 30 * k];
        c.strokeStyle = '#ffc21a';
        c.lineWidth = 2.5 * k;
        c.strokeRect(x - pw / 2 - 2 * k, y - pd / 2 - 2 * k, pw + 4 * k, pd + 4 * k);
        if (SIZED.has(i.k))
          for (const a of [-1, 1])
            for (const b of [-1, 1]) {
              c.fillStyle = '#ffc21a';
              c.fillRect(x + (a * pw) / 2 - 5 * k, y + (b * pd) / 2 - 5 * k, 10 * k, 10 * k);
            }
      }
    }
  }
}
