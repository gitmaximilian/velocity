import './ui/style.css';
import { App } from './core/App';
import { setLang, t } from './i18n';
import { h } from './ui/dom';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;

try {
  const app = new App(canvas, ui);
  if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) Object.assign(window, { velocity: app });
} catch (e) {
  setLang('auto');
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
