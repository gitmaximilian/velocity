import { de } from './de';
import { en } from './en';

export type Key = keyof typeof de;
type Vars = Record<string, string | number>;
let dict: Record<Key, string> = de;
export let lang: 'de' | 'en' = 'de';

export function setLang(l: 'auto' | 'de' | 'en'): void {
  lang = l === 'auto' ? (typeof navigator !== 'undefined' && !navigator.language.toLowerCase().startsWith('de') ? 'en' : 'de') : l;
  dict = lang === 'de' ? de : en;
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}
export function t(k: Key, v?: Vars): string {
  const s = dict[k] ?? k;
  return v ? s.replace(/\{(\w+)\}/g, (_, n: string) => String(v[n] ?? '')) : s;
}
/** For keys put together at runtime. */
export const tx = (k: string, v?: Vars): string => t(k as Key, v);
export const fmt = (n: number, digits = 0): string =>
  n.toLocaleString(lang === 'de' ? 'de-AT' : 'en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export function clock(s: number): string {
  const v = Math.max(0, Math.ceil(s));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
}
export function lap(s: number): string {
  return `${Math.floor(s / 60)}:${fmt(s % 60, 2).padStart(5, '0')}`;
}
