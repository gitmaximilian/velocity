import './ui/style.css';
import { App } from './core/App';
import { setLang, t } from './i18n';
import { h } from './ui/dom';

// A visit in the seconds of an update can meet a file that is not there yet, and the browser would remember that. Fetch afresh, once.
addEventListener('vite:preloadError', () => {
  if (sessionStorage.getItem('afresh')) return;
  const files = performance.getEntriesByType('resource').filter((e) => e.name.startsWith(new URL('./assets/', location.href).href));
  void Promise.all(files.map((e) => fetch(e.name, { cache: 'reload' }))).then((got) => {
    if (!got.every((r) => r.ok)) return;
    sessionStorage.setItem('afresh', '1');
    location.reload();
  }, console.warn);
});

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;

try {
  const app = new App(canvas, ui);
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) Object.assign(window, { velocity: app });
} catch (e) {
  setLang('en');
  console.error(e);
  ui.append(
    h(
      'div',
      { class: 'over', role: 'alert' },
      h('p', { style: 'max-width:32ch;font-size:20px;font-weight:600;text-align:center' }, t('webgl'))
    )
  );
}
if ('serviceWorker' in navigator && import.meta.env.PROD) void import('./pwa').then((m) => m.register(ui));
