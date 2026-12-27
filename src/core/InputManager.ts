export class InputManager {
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private mouseButtons = new Set<number>();
  private mouseJustPressed = new Set<number>();

  private mouseDX = 0;
  private mouseDY = 0;
  private wheelDelta = 0;

  private jumpBufferTimer = 0;
  private lastShiftDownTime = 0;
  public doubleTapShiftFlag = false;

  public pointerLocked = false;
  private canvas: HTMLCanvasElement;
  private onPauseToggle: () => void;
  private onQuickLoadoutToggle: () => void;
  private onPointerLockChangeCb?: (locked: boolean) => void;

  constructor(
    canvas: HTMLCanvasElement,
    onPauseToggle: () => void,
    onQuickLoadoutToggle: () => void,
    onPointerLockChange?: (locked: boolean) => void
  ) {
    this.canvas = canvas;
    this.onPauseToggle = onPauseToggle;
    this.onQuickLoadoutToggle = onQuickLoadoutToggle;
    this.onPointerLockChangeCb = onPointerLockChange;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('wheel', this.handleWheel, { passive: true });
    window.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
  }

  requestPointerLock(): void {
    if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
      try {
        const res = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Browser may reject if not user-gesture initiated
      }
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement && document.exitPointerLock) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
  }

  isDown(code: string): boolean {
    return this.keys.has(code);
  }

  wasPressed(code: string): boolean {
    return this.justPressed.has(code);
  }

  isMouseDown(button: number): boolean {
    return this.mouseButtons.has(button);
  }

  wasMousePressed(button: number): boolean {
    return this.mouseJustPressed.has(button);
  }

  consumeMouseDelta(): { dx: number; dy: number } {
    const dx = this.mouseDX;
    const dy = this.mouseDY;
    this.mouseDX = 0;
    this.mouseDY = 0;
    return { dx, dy };
  }

  consumeWheel(): number {
    const w = this.wheelDelta;
    this.wheelDelta = 0;
    return w;
  }

  hasBufferedJump(): boolean {
    return this.jumpBufferTimer > 0;
  }

  consumeBufferedJump(): void {
    this.jumpBufferTimer = 0;
  }

  tickBuffer(dt: number): void {
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }
  }

  endFrame(): void {
    this.justPressed.clear();
    this.mouseJustPressed.clear();
    this.doubleTapShiftFlag = false;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (!this.keys.has(e.code)) {
      this.justPressed.add(e.code);
      if (e.code === 'Space') {
        this.jumpBufferTimer = 0.12;
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        const now = performance.now();
        if (now - this.lastShiftDownTime < 280) {
          this.doubleTapShiftFlag = true;
        }
        this.lastShiftDownTime = now;
      }
      if (e.code === 'KeyP') {
        this.onPauseToggle();
      }
      if (e.code === 'KeyB') {
        this.onQuickLoadoutToggle();
      }
    }
    this.keys.add(e.code);

    if (
      this.pointerLocked &&
      ['Space', 'AltLeft', 'ControlLeft', 'Tab'].includes(e.code)
    ) {
      e.preventDefault();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked) return;
    // Clamp absurd spike frames on browser pointer-lock acquire
    const dx = Math.max(-180, Math.min(180, e.movementX));
    const dy = Math.max(-180, Math.min(180, e.movementY));
    this.mouseDX += dx;
    this.mouseDY += dy;
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (!this.pointerLocked) return;
    if (!this.mouseButtons.has(e.button)) {
      this.mouseJustPressed.add(e.button);
    }
    this.mouseButtons.add(e.button);
  };

  private handleMouseUp = (e: MouseEvent): void => {
    this.mouseButtons.delete(e.button);
  };

  private handleWheel = (e: WheelEvent): void => {
    if (!this.pointerLocked) return;
    this.wheelDelta += Math.sign(e.deltaY);
  };

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.pointerLocked || e.target === this.canvas) {
      e.preventDefault();
    }
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.justPressed.clear();
    this.mouseButtons.clear();
    this.mouseJustPressed.clear();
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    if (!this.pointerLocked) {
      this.mouseButtons.clear();
    }
    this.onPointerLockChangeCb?.(this.pointerLocked);
  };

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
  }
}
