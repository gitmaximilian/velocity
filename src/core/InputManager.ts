export type Action =
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'jump'
  | 'slide'
  | 'dive'
  | 'evade'
  | 'pulse'
  | 'sprint'
  | 'fire'
  | 'ads'
  | 'reload'
  | 'swap'
  | 'slot1'
  | 'slot2'
  | 'use'
  | 'grenade'
  | 'tactical'
  | 'melee'
  | 'slot3'
  | 'streak1'
  | 'streak2'
  | 'streak3'
  | 'ping'
  | 'chat1'
  | 'chat2'
  | 'chat3'
  | 'chat4'
  | 'scores'
  | 'pause'
  | 'loadout'
  | 'skip'
  | 'inspect';

export type Bindings = Record<Action, string[]>;

/** Codes: KeyboardEvent.code, `Mouse0..4`, `WheelUp/WheelDown`, `Pad0..16`. */
export const DEFAULT_BINDINGS: Bindings = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space', 'Pad0'],
  slide: ['KeyC', 'ControlLeft', 'Pad1'],
  dive: ['AltLeft', 'KeyZ', 'Pad13'],
  evade: ['KeyE', 'Pad4'],
  pulse: ['KeyX'],
  sprint: ['ShiftLeft', 'Pad10'],
  fire: ['Mouse0', 'Pad7'],
  ads: ['Mouse2', 'Pad6'],
  reload: ['KeyR', 'Pad2'],
  swap: ['KeyQ', 'WheelUp', 'WheelDown', 'Pad3'],
  slot1: ['Digit1'],
  slot2: ['Digit2'],
  use: ['KeyF', 'Pad2'],
  grenade: ['KeyG', 'Pad5'],
  tactical: ['KeyT'],
  melee: ['KeyV', 'Pad11'],
  slot3: ['Digit3'],
  streak1: ['Digit4'],
  streak2: ['Digit5'],
  streak3: ['Digit6'],
  ping: ['Mouse1', 'KeyH', 'Pad12'],
  chat1: ['F1'],
  chat2: ['F2'],
  chat3: ['F3'],
  chat4: ['F4'],
  scores: ['Tab', 'Pad8'],
  pause: ['KeyP', 'Pad9'],
  loadout: ['KeyB', 'Pad14'],
  skip: ['KeyN', 'Pad15'],
  inspect: ['KeyF', 'KeyI'],
};

/** What the movement code needs. Tests, the net code and the tutorial can feed it without a browser. */
export interface MoveInput {
  moveX: number;
  moveY: number;
  isDown(a: Action): boolean;
  /** True exactly once per press for the fixed-step consumer. */
  stepPressed(a: Action): boolean;
  hasBufferedJump(): boolean;
  consumeBufferedJump(): void;
}

/** What still works while a page lies over the match. */
const PAGE_ACTIONS: ReadonlySet<Action> = new Set([
  'forward',
  'back',
  'left',
  'right',
  'jump',
  'sprint',
  'slide',
  'pause',
  'loadout',
  'skip',
]);
const JUMP_BUFFER = 0.12;
/** An Escape this soon after the lock ended is the one that ended it, in milliseconds. */
const SAME_ESCAPE = 300;

/**
 * Presses are queued separately for the 120 Hz step and for the render frame.
 * A press survives frames without a physics step and never acts twice in a frame with several steps.
 */
export class PressQueue {
  private down = new Set<Action>();
  private queued = new Set<Action>();
  private step = new Set<Action>();
  private frame = new Set<Action>();
  private jumpBuffer = 0;

  press(a: Action): void {
    if (this.down.has(a)) return;
    this.down.add(a);
    this.queued.add(a);
    this.frame.add(a);
    if (a === 'jump') this.jumpBuffer = JUMP_BUFFER;
  }
  /** For inputs without a held state, such as the wheel. */
  tap(a: Action): void {
    this.queued.add(a);
    this.frame.add(a);
    if (a === 'jump') this.jumpBuffer = JUMP_BUFFER;
  }
  release(a: Action): void {
    this.down.delete(a);
  }
  /** As if it had never been pressed. */
  cancel(a: Action): void {
    this.down.delete(a);
    this.queued.delete(a);
    this.frame.delete(a);
  }
  /** Lets go of everything else. */
  keep(some: ReadonlySet<Action>): void {
    for (const a of [...this.down]) if (!some.has(a)) this.cancel(a);
  }
  releaseAll(): void {
    this.down.clear();
    this.queued.clear();
    this.step.clear();
    this.frame.clear();
    this.jumpBuffer = 0;
  }
  isDown(a: Action): boolean {
    return this.down.has(a);
  }
  beginStep(dt: number): void {
    const t = this.step;
    this.step = this.queued;
    this.queued = t;
    this.queued.clear();
    if (!this.step.has('jump')) this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
  }
  stepPressed(a: Action): boolean {
    return this.step.has(a);
  }
  framePressed(a: Action): boolean {
    return this.frame.has(a);
  }
  endFrame(): void {
    this.frame.clear();
  }
  hasBufferedJump(): boolean {
    return this.jumpBuffer > 0;
  }
  consumeBufferedJump(): void {
    this.jumpBuffer = 0;
  }
}

export class InputManager implements MoveInput {
  public moveX = 0;
  public moveY = 0;
  public pointerLocked = false;
  /** Without a mouse (touch, gamepad) the game must not pause when the pointer is not locked. */
  public device: 'mouse' | 'pad' | 'touch' = 'mouse';
  public active = false;
  /** The browser refuses to lock the pointer even after a click: play with the plain mouse. */
  public free = false;
  /** When the lock last ended or Escape was last pressed. Browsers refuse a new lock for a moment after that. */
  public leftAt = -Infinity;
  public bindings: Bindings;
  public holdToggles = { ads: false, sprint: false };

  private q = new PressQueue();
  private codeToActions = new Map<string, Action[]>();
  private mdx = 0;
  private mdy = 0;
  private lookX = 0;
  private lookY = 0;
  private padPrev = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private canvas: HTMLCanvasElement;
  private capture: ((code: string) => void) | null = null;

  /**
   * A page that lies over the running match and works with the plain mouse, such as the market. It gets every key first
   * and says whether it used it. Walking goes on, aiming and shooting wait.
   */
  public page: ((code: string, down: boolean) => boolean) | null = null;

  public onAction?: (a: Action) => void;
  public onLockChange?: (locked: boolean) => void;
  /** A click or a game key while the mouse is not captured: the moment at which browsers allow a lock. */
  public onLoose?: () => void;
  /** Escape, unless it was the one that released the mouse. */
  public onEscape?: () => void;

  constructor(canvas: HTMLCanvasElement, bindings: Bindings) {
    this.canvas = canvas;
    this.bindings = bindings;
    this.setBindings(bindings);
    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', this.keyUp);
    window.addEventListener('mousemove', this.mouseMove);
    window.addEventListener('mousedown', this.mouseDown);
    window.addEventListener('mouseup', this.mouseUp);
    window.addEventListener('wheel', this.wheel, { passive: true });
    window.addEventListener('contextmenu', (e) => {
      if (this.pointerLocked || e.target === this.canvas) e.preventDefault();
    });
    window.addEventListener('blur', () => this.q.releaseAll());
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (this.pointerLocked) {
        // The click that captured the mouse was not meant as a shot
        if (this.free) for (let i = 0; i < 5; i++) for (const a of this.codeToActions.get(`Mouse${i}`) ?? []) this.q.cancel(a);
        this.free = false;
      } else {
        // Nobody stops walking because a page opened, and it was not the player who let go of the mouse
        if (this.page) this.q.keep(PAGE_ACTIONS);
        else {
          this.leftAt = performance.now();
          this.q.releaseAll();
        }
      }
      this.onLockChange?.(this.pointerLocked);
    });
  }

  setBindings(b: Bindings): void {
    this.bindings = b;
    this.codeToActions.clear();
    for (const a of Object.keys(b) as Action[]) {
      for (const code of b[a]) {
        const list = this.codeToActions.get(code) ?? [];
        list.push(a);
        this.codeToActions.set(code, list);
      }
    }
  }

  /** Next key, button or wheel step goes to the callback instead of the game. */
  captureNext(cb: (code: string) => void): void {
    this.capture = cb;
  }

  /** Resolves to false when the browser refuses. */
  async lock(): Promise<boolean> {
    if (document.pointerLockElement === this.canvas) return true;
    try {
      await (this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined);
    } catch {
      return false;
    }
    // Older browsers return nothing and answer with an event
    if (!document.pointerLockElement) await new Promise((r) => setTimeout(r, 120));
    return document.pointerLockElement === this.canvas;
  }
  exitPointerLock(): void {
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  isDown(a: Action): boolean {
    return this.q.isDown(a);
  }
  stepPressed(a: Action): boolean {
    return this.q.stepPressed(a);
  }
  framePressed(a: Action): boolean {
    return this.q.framePressed(a);
  }
  hasBufferedJump(): boolean {
    return this.q.hasBufferedJump();
  }
  consumeBufferedJump(): void {
    this.q.consumeBufferedJump();
  }
  beginStep(dt: number): void {
    this.q.beginStep(dt);
  }
  endFrame(): void {
    this.q.endFrame();
  }
  releaseAll(): void {
    this.q.releaseAll();
    this.mdx = this.mdy = 0;
  }

  /** Mouse counts since the last call, plus stick/touch look in rad/s. */
  consumeLook(): { dx: number; dy: number; rx: number; ry: number } {
    const out = { dx: this.mdx, dy: this.mdy, rx: this.lookX, ry: this.lookY };
    this.mdx = this.mdy = 0;
    return out;
  }

  press(a: Action): void {
    this.q.press(a);
    this.onAction?.(a);
  }
  release(a: Action): void {
    this.q.release(a);
  }
  setTouchMove(x: number, y: number): void {
    this.touchMove.x = x;
    this.touchMove.y = y;
  }
  addLook(dx: number, dy: number): void {
    this.mdx += dx;
    this.mdy += dy;
  }

  /** Once per frame before reading anything. */
  poll(): void {
    let x = (this.q.isDown('right') ? 1 : 0) - (this.q.isDown('left') ? 1 : 0);
    let y = (this.q.isDown('forward') ? 1 : 0) - (this.q.isDown('back') ? 1 : 0);
    this.lookX = this.lookY = 0;
    const pad = this.readPad();
    if (pad) {
      const dz = (v: number) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86);
      const ax = dz(pad.axes[0] ?? 0);
      const ay = dz(pad.axes[1] ?? 0);
      if (ax || ay) {
        x = ax;
        y = -ay;
      }
      const rx = dz(pad.axes[2] ?? 0);
      const ry = dz(pad.axes[3] ?? 0);
      this.lookX = Math.sign(rx) * Math.pow(Math.abs(rx), 1.7);
      this.lookY = Math.sign(ry) * Math.pow(Math.abs(ry), 1.7);
      if (ax || ay || rx || ry) this.device = 'pad';
    }
    if (this.touchMove.x || this.touchMove.y) {
      x = this.touchMove.x;
      y = this.touchMove.y;
    }
    this.moveX = x;
    this.moveY = y;
  }

  /** Lets the controller shake, if that is what the player holds. Two motors: `heavy` rumbles, `light` buzzes. */
  rumble(heavy: number, light: number, ms: number): void {
    if (this.device !== 'pad' || this.still) return;
    const now = performance.now();
    // A weaker one never cuts off a stronger one
    if (now < this.rumbleEnd && heavy + light < this.rumbleK) return;
    this.rumbleEnd = now + ms;
    this.rumbleK = heavy + light;
    for (const p of navigator.getGamepads?.() ?? [])
      void p?.vibrationActuator
        ?.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, heavy), weakMagnitude: Math.min(1, light) })
        ?.catch(() => undefined);
  }
  /** No shaking at all. */
  public still = false;
  private rumbleEnd = 0;
  private rumbleK = 0;
  private readPad(): Gamepad | null {
    const pads = navigator.getGamepads?.() ?? [];
    let pad: Gamepad | null = null;
    for (const p of pads) if (p?.connected) pad = p;
    if (!pad) return null;
    const now = new Set<string>();
    pad.buttons.forEach((b, i) => {
      if (b.pressed || b.value > 0.4) now.add(`Pad${i}`);
    });
    for (const c of now) {
      if (this.padPrev.has(c)) continue;
      this.device = 'pad';
      this.codeDown(c);
    }
    for (const c of this.padPrev) if (!now.has(c)) this.codeUp(c);
    this.padPrev = now;
    return pad;
  }

  private codeDown(code: string): boolean {
    if (this.capture) {
      const cb = this.capture;
      this.capture = null;
      cb(code);
      return true;
    }
    if (this.page?.(code, true)) return true;
    const actions = this.codeToActions.get(code);
    if (!actions) return false;
    for (const a of actions) {
      if (this.page && !PAGE_ACTIONS.has(a)) continue;
      if (this.active || a === 'pause' || a === 'loadout') {
        if ((a === 'ads' && this.holdToggles.ads) || (a === 'sprint' && this.holdToggles.sprint)) {
          if (this.q.isDown(a)) this.q.release(a);
          else this.q.press(a);
        } else this.q.press(a);
        this.onAction?.(a);
      }
    }
    return true;
  }
  private codeUp(code: string): void {
    this.page?.(code, false);
    for (const a of this.codeToActions.get(code) ?? []) {
      if ((a === 'ads' && this.holdToggles.ads) || (a === 'sprint' && this.holdToggles.sprint)) continue;
      // Another key bound to the same action may still be held; the last release wins, which players expect
      this.q.release(a);
    }
  }

  private keyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' && !this.capture) {
      if (e.repeat) return;
      const now = performance.now();
      const same = now - this.leftAt < SAME_ESCAPE;
      this.leftAt = now;
      if (!same) this.onEscape?.();
      return;
    }
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (this.capture) {
      e.preventDefault();
      if (e.code === 'Escape') this.capture = null;
      else this.codeDown(e.code);
      return;
    }
    if (e.repeat) {
      if (this.active) e.preventDefault();
      return;
    }
    this.device = 'mouse';
    const was = this.active;
    this.codeDown(e.code);
    if (!this.active || !(this.page || this.codeToActions.has(e.code))) return;
    e.preventDefault();
    if (was && !this.pointerLocked && !this.free && !this.page) this.onLoose?.();
  };
  private keyUp = (e: KeyboardEvent): void => this.codeUp(e.code);
  private mouseMove = (e: MouseEvent): void => {
    if (this.page || (!this.pointerLocked && !(this.free && this.active))) return;
    this.device = 'mouse';
    // Browsers report absurd jumps on the first event after locking
    this.mdx += Math.max(-220, Math.min(220, e.movementX));
    this.mdy += Math.max(-220, Math.min(220, e.movementY));
  };
  private mouseDown = (e: MouseEvent): void => {
    if (this.capture) {
      e.preventDefault();
      this.codeDown(`Mouse${e.button}`);
      return;
    }
    if (this.page) return;
    // Locking under a pressed button would swallow its click
    if (this.active && !this.pointerLocked && !(e.target as Element | null)?.closest?.('button, input')) this.onLoose?.();
    if (this.pointerLocked || (this.free && this.active)) this.codeDown(`Mouse${e.button}`);
  };
  private mouseUp = (e: MouseEvent): void => this.codeUp(`Mouse${e.button}`);
  private wheel = (e: WheelEvent): void => {
    if (this.page || (!this.pointerLocked && !(this.free && this.active))) return;
    for (const a of this.codeToActions.get(e.deltaY > 0 ? 'WheelDown' : 'WheelUp') ?? []) {
      this.q.tap(a);
      this.onAction?.(a);
    }
  };
}
