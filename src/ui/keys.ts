import type { Action, Bindings } from '../core/InputManager';
import { lang } from '../i18n';

const MOUSE: Record<string, [string, string]> = {
  Mouse0: ['LMT', 'LMB'],
  Mouse1: ['MMT', 'MMB'],
  Mouse2: ['RMT', 'RMB'],
  WheelUp: ['Rad auf', 'Wheel up'],
  WheelDown: ['Rad ab', 'Wheel down'],
};
const NAMES: Record<string, [string, string]> = {
  Space: ['Leertaste', 'Space'],
  ShiftLeft: ['Shift', 'Shift'],
  ShiftRight: ['Shift rechts', 'Right Shift'],
  ControlLeft: ['Strg', 'Ctrl'],
  AltLeft: ['Alt', 'Alt'],
  Tab: ['Tab', 'Tab'],
  Enter: ['Enter', 'Enter'],
  Escape: ['Esc', 'Esc'],
  ArrowUp: ['↑', '↑'],
  ArrowDown: ['↓', '↓'],
  ArrowLeft: ['←', '←'],
  ArrowRight: ['→', '→'],
  ...MOUSE,
};
const PAD = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', '↑', '↓', '←', '→'];
let layout: Map<string, string> | null = null;
/** Letters as printed on this keyboard, so QWERTZ shows Y and Z correctly. */
export async function readLayout(): Promise<void> {
  const k = (navigator as unknown as { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }).keyboard;
  layout = (await k?.getLayoutMap?.().catch(() => null)) ?? null;
}
export function keyName(code: string): string {
  const n = NAMES[code];
  if (n) return n[lang === 'de' ? 0 : 1];
  if (code.startsWith('Pad')) return PAD[Number(code.slice(3))] ?? code;
  const l = layout?.get(code);
  if (l) return l.toUpperCase();
  return code.replace(/^Key|^Digit|^Numpad/, '');
}
export function keyFor(b: Bindings, a: Action, pad: boolean): string {
  const c = b[a].find((x) => x.startsWith('Pad') === pad) ?? b[a][0];
  return c ? keyName(c) : '–';
}
