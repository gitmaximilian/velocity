import { t } from './i18n';
import { h } from './ui/dom';

/** Keeps the game playable without a connection and offers updates instead of forcing them. */
export async function register(ui: HTMLElement): Promise<void> {
  try {
    const reg = await navigator.serviceWorker.register('./sw.js');
    const offer = (w: ServiceWorker) => {
      const box = h(
        'div',
        { class: 'toast', role: 'status' },
        h('span', null, t('upd_ready')),
        h(
          'button',
          {
            class: 'link',
            onclick: () => {
              w.postMessage('activate');
              box.remove();
            },
          },
          t('upd_go')
        )
      );
      ui.append(box);
    };
    const watch = (w: ServiceWorker | null) =>
      w?.addEventListener('statechange', () => w.state === 'installed' && navigator.serviceWorker.controller && offer(w));
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    let had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (had) location.reload();
      had = true;
    });
  } catch {
    // The game also runs without it
  }
}
