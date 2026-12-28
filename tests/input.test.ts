import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_BINDINGS, InputManager } from '../src/core/InputManager';

/** Just enough of a browser to press keys and to hand out or take away the mouse. */
class FakeDocument extends EventTarget {
  pointerLockElement: unknown = null;
  exitPointerLock = (): void => this.hold(null);
  hold(e: unknown): void {
    this.pointerLockElement = e;
    this.dispatchEvent(new Event('pointerlockchange'));
  }
}
let win: EventTarget;
let doc: FakeDocument;
let input: InputManager;
const canvas = {} as HTMLCanvasElement;
const send = (type: string, props: object): void => void win.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), props));
const key = (code: string, repeat = false): void => send('keydown', { code, repeat });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', (win = new EventTarget()));
  vi.stubGlobal('document', (doc = new FakeDocument()));
  input = new InputManager(canvas, structuredClone(DEFAULT_BINDINGS));
  input.active = true;
  input.onLoose = vi.fn();
  input.onEscape = vi.fn();
  vi.advanceTimersByTime(5000);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('capturing the mouse', () => {
  it('asks again with every click and game key, and the click does not fire', () => {
    send('mousedown', { button: 0 });
    expect(input.onLoose).toHaveBeenCalledTimes(1);
    expect(input.isDown('fire')).toBe(false);
    key('KeyW');
    expect(input.onLoose).toHaveBeenCalledTimes(2);
    expect(input.isDown('forward')).toBe(true);
    // Fullscreen, not a key of the game
    key('F11');
    expect(input.onLoose).toHaveBeenCalledTimes(2);
  });
  it('leaves the mouse alone outside a match and once it is captured', () => {
    input.active = false;
    send('mousedown', { button: 0 });
    input.active = true;
    doc.hold(canvas);
    send('mousedown', { button: 0 });
    key('KeyW');
    expect(input.onLoose).not.toHaveBeenCalled();
    expect(input.isDown('fire')).toBe(true);
  });
  it('fires with the plain mouse as a last resort, and a late lock ends that without a shot', () => {
    input.free = true;
    send('mousedown', { button: 0 });
    expect(input.isDown('fire')).toBe(true);
    expect(input.onLoose).toHaveBeenCalledTimes(1);
    key('KeyW');
    doc.hold(canvas);
    expect(input.free).toBe(false);
    expect(input.isDown('fire')).toBe(false);
    expect(input.framePressed('fire')).toBe(false);
    input.beginStep(1 / 120);
    expect(input.stepPressed('fire')).toBe(false);
    expect(input.isDown('forward')).toBe(true);
  });
});

describe('Escape', () => {
  it('counts once per press', () => {
    key('Escape');
    key('Escape', true);
    expect(input.onEscape).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(400);
    key('Escape');
    expect(input.onEscape).toHaveBeenCalledTimes(2);
  });
  it('is not heard again when it has just released the mouse', () => {
    doc.hold(canvas);
    doc.hold(null);
    vi.advanceTimersByTime(20);
    key('Escape');
    expect(input.onEscape).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    key('Escape');
    expect(input.onEscape).toHaveBeenCalledTimes(1);
  });
  it('only cancels while a key is being chosen', () => {
    const chosen = vi.fn();
    input.captureNext(chosen);
    key('Escape');
    expect(input.onEscape).not.toHaveBeenCalled();
    key('KeyW');
    expect(chosen).not.toHaveBeenCalled();
  });
});

describe('a page over the running match', () => {
  const used: string[] = [];
  beforeEach(() => {
    used.length = 0;
    doc.hold(canvas);
    input.page = (code, down) => code === 'Digit1' && (down && used.push(code), true);
  });
  it('gets its keys first, walking goes on, and shooting waits', () => {
    key('KeyW');
    key('Digit1');
    expect(used).toEqual(['Digit1']);
    expect(input.isDown('forward')).toBe(true);
    expect(input.isDown('slot1')).toBe(false);
    key('KeyR');
    expect(input.isDown('reload')).toBe(false);
    send('mousedown', { button: 0 });
    expect(input.isDown('fire')).toBe(false);
  });
  it('keeps the player walking when the mouse comes free, and nobody asks for it', () => {
    key('KeyW');
    doc.exitPointerLock();
    expect(input.isDown('forward')).toBe(true);
    key('KeyD');
    send('mousedown', { button: 0 });
    expect(input.onLoose).not.toHaveBeenCalled();
    input.page = null;
    send('mousedown', { button: 0 });
    expect(input.onLoose).toHaveBeenCalledTimes(1);
  });
  it('leaves Escape to whoever opened it', () => {
    doc.exitPointerLock();
    key('Escape');
    expect(input.onEscape).toHaveBeenCalledTimes(1);
  });
});
