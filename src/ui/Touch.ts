import type { Action, InputManager } from '../core/InputManager';
import { t, tx } from '../i18n';
import { h } from './dom';
import type { Hud } from './Hud';
import { equipmentIcon, sign, streakIcon, causeMark } from './icons';

/** Thumb controls: stick on the left, look on the right, one button per action. */
export class Touch {
  public readonly el: HTMLElement;
  constructor(root: HTMLElement, input: InputManager, hud: Hud) {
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
    const at: [Action, number, number, Element, boolean?][] = [
      ['fire', 34, 74, sign('fire'), true],
      ['ads', 128, 44, sign('ads')],
      ['jump', 26, 176, sign('jump')],
      ['slide', 104, 132, sign('slide')],
      ['reload', 208, 26, sign('reload')],
      ['evade', 178, 104, sign('evade')],
      ['pulse', 238, 236, sign('pulse')],
      ['grenade', 98, 212, equipmentIcon('frag')],
      ['tactical', 168, 178, equipmentIcon('flash')],
      ['melee', 238, 166, causeMark('melee')],
      ['swap', 26, 256, sign('swap')],
      ['use', 246, 96, sign('use')],
    ];
    for (const [a, r, b, icon, big] of at) {
      const k = h(
        'button',
        {
          class: big ? 'big' : '',
          'aria-label': tx(`k_${a}`),
          style: `right:calc(${r}px + env(safe-area-inset-right));bottom:calc(${b}px + var(--lift, 0px))`,
        },
        icon
      );
      // Firing and aiming still turn the view, so one thumb is enough
      drag(k, a);
      this.el.append(k);
    }
    // One button per waiting scorestreak, below the kill feed
    const streaks = ([0, 1, 2] as const).map((i) => {
      const k = h('button', { hidden: true, style: `right:calc(${26 + i * 62}px + env(safe-area-inset-right));top:86px` });
      drag(k, `streak${i + 1}` as Action);
      this.el.append(k);
      return k;
    });
    hud.onStreak = (i, id, ready) => {
      streaks[i].hidden = !ready;
      streaks[i].setAttribute('aria-label', tx(`st_${id}`));
      streaks[i].replaceChildren(streakIcon(id));
    };
    // Night shift: the market, and the next round during a break
    const shift = (['loadout', 'skip'] as const).map((a, i) => {
      const k = h(
        'button',
        { class: `stop shiftkey k${i}`, hidden: true, 'aria-label': t(i ? 'mk_ready' : 'market') },
        sign(i ? 'next' : 'market')
      );
      k.addEventListener('click', () => {
        input.press(a);
        input.release(a);
      });
      this.el.append(k);
      return k;
    });
    hud.onNight = (market, rest) => [market, rest].forEach((on, i) => (shift[i].hidden = !on));
    const p = h('button', { class: 'stop', 'aria-label': t('k_pause') }, sign('pause'));
    p.addEventListener('click', () => input.press('pause'));
    p.addEventListener('pointerup', () => input.release('pause'));
    this.el.append(p);
  }
}
