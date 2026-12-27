import type { App } from 'electron';

/**
 * What a script of the page can reach beyond the page: Node, another window, and a file outside the page's build. It
 * runs in the page.
 */
export const reachInPage = () => {
  return fetch('/assets/..%2f..%2fserver/index.js').then((outside) => {
    return {
      hasNode: typeof process === 'object',
      opened: open('launcher://app/'),
      origin: location.origin,
      outside: outside.status,
    };
  });
};

/**
 * Quits the app in a moment, since the call that asks for it closes with the app. It runs in Electron's main process.
 */
export const quitInElectron = ({ app }: { readonly app: App }) => {
  setTimeout(() => {
    app.quit();
  }, 0);
};
