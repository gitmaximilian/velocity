type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

/** Builds an element. Text always goes in as text, so names from other players stay harmless. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props | null,
  ...kids: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = String(v);
    else if (k === 'style') e.style.cssText = String(v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'value') (e as HTMLInputElement).value = String(v);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat()) if (c) e.append(c);
  return e;
}
export function fill(e: Element, ...kids: (Child | Child[])[]): void {
  e.replaceChildren(...(kids.flat().filter(Boolean) as (Node | string)[]));
}
export function svg(viewBox: string, inner: string, cls = ''): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', viewBox);
  if (cls) s.setAttribute('class', cls);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = inner;
  return s;
}
/** Text node that only touches the page when the value changes. */
export class Txt {
  private last: string | null = null;
  constructor(private e: Element) {}
  set(v: string): boolean {
    if (v === this.last) return false;
    this.last = v;
    this.e.textContent = v;
    return true;
  }
}
/** Whole number with the same rule. Compares before it builds a string, so an unchanged value costs nothing. */
export class Int {
  private last = -Infinity;
  constructor(private e: Element) {}
  set(v: number): boolean {
    if (Object.is(v, this.last)) return false;
    this.last = v;
    this.e.textContent = Number.isFinite(v) ? String(v) : '';
    return true;
  }
}
/** Style variable with the same rule. */
export class Var {
  private last = NaN;
  constructor(
    private e: HTMLElement,
    private name: string,
    private unit = '',
    private step = 0.002
  ) {}
  set(v: number): void {
    if (Math.abs(v - this.last) < this.step) return;
    this.last = v;
    this.e.style.setProperty(this.name, v.toFixed(3) + this.unit);
  }
}
export function toggle(e: Element, cls: string, on: boolean): void {
  if (e.classList.contains(cls) !== on) e.classList.toggle(cls, on);
}
