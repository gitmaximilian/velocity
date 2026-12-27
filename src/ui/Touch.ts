import type { Action, InputManager } from '../core/InputManager';
import { h, svg } from './dom';

const ICON: Partial<Record<Action, string>> = {
  fire: '<circle cx="12" cy="12" r="4"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/>',
  ads: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8M8 12h8"/>',
  jump: '<path d="M12 20V5M5 12l7-7 7 7"/>',
  slide: '<path d="M4 8l7 8h9M15 11l5 5-5 5"/>',
  reload: '<path d="M19 12a7 7 0 1 1-2-5M17 2v5h-5"/>',
  swap: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
  grenade: '<circle cx="12" cy="14" r="6"/><path d="M10 8V4h5l3 3"/>',
  use: '<path d="M7 12V6a2 2 0 0 1 4 0v5V4a2 2 0 0 1 4 0v8l2-1a2 2 0 0 1 2 3l-4 7H9l-4-6z"/>',
  evade: '<path d="M3 12h13M11 6l6 6-6 6M21 5v14"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
};
/** Thumb controls: stick on the left, look on the right, one button per action. */
export class Touch {
  public readonly el: HTMLElement;
  constructor(root: HTMLElement, input: InputManager) {
    const nub = h('i', null);
    const stick = h('div', { class: 'stick', hidden: true }, nub);
    const pad = h('div', { class: 'pad' });
    const look = h('div', { class: 'look' });
    this.el = h('div', { class: 'touch', hidden: true }, look, pad, stick);
    root.append(this.el);
    let id = -1;
    let ox = 0;
    let oy = 0;
    pad.addEventListener('pointerdown', (e) => {
      id = e.pointerId;
      ox = e.clientX;
      oy = e.clientY;
      pad.setPointerCapture(id);
      stick.hidden = false;
      stick.style.left = `${ox - 56}px`;
      stick.style.top = `${oy - 56}px`;
      nub.style.transform = '';
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - ox;
      const dy = e.clientY - oy;
      const l = Math.hypot(dx, dy);
      const k = l > 46 ? 46 / l : 1;
      nub.style.transform = `translate(${dx * k}px,${dy * k}px)`;
      input.setTouchMove((dx * k) / 46, (-dy * k) / 46);
      if (dy * k < -43) input.press('sprint');
      else input.release('sprint');
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      stick.hidden = true;
      input.setTouchMove(0, 0);
      input.release('sprint');
    };
    pad.addEventListener('pointerup', up);
    pad.addEventListener('pointercancel', up);
    const drag = (e: HTMLElement, a?: Action) => {
      let p = -1;
      let lx = 0;
      let ly = 0;
      e.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        p = ev.pointerId;
        lx = ev.clientX;
        ly = ev.clientY;
        e.setPointerCapture(p);
        if (a) input.press(a);
      });
      e.addEventListener('pointermove', (ev) => {
        if (ev.pointerId !== p) return;
        input.addLook((ev.clientX - lx) * 2.6, (ev.clientY - ly) * 2.6);
        lx = ev.clientX;
        ly = ev.clientY;
      });
      const end = (ev: PointerEvent) => {
        if (ev.pointerId !== p) return;
        p = -1;
        if (a) input.release(a);
      };
      e.addEventListener('pointerup', end);
      e.addEventListener('pointercancel', end);
    };
    drag(look);
    const at: [Action, number, number, boolean?][] = [
      ['fire', 34, 74, true],
      ['ads', 128, 44],
      ['jump', 26, 176],
      ['slide', 104, 132],
      ['reload', 208, 26],
      ['evade', 178, 104],
      ['grenade', 98, 212],
      ['swap', 26, 256],
      ['use', 246, 96],
    ];
    for (const [a, r, b, big] of at) {
      const k = h(
        'button',
        { class: big ? 'big' : '', 'aria-label': a, style: `right:calc(${r}px + env(safe-area-inset-right));bottom:${b}px` },
        svg('0 0 24 24', ICON[a]!)
      );
      // Firing and aiming still turn the view, so one thumb is enough
      drag(k, a);
      this.el.append(k);
    }
    const p = h(
      'button',
      { 'aria-label': 'Pause', style: 'left:50%;top:64px;width:46px;height:46px;margin-left:120px' },
      svg('0 0 24 24', ICON.pause!)
    );
    p.addEventListener('click', () => input.press('pause'));
    p.addEventListener('pointerup', () => input.release('pause'));
    this.el.append(p);
  }
}
