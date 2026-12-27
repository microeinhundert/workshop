import type { App, BrowserWindow } from 'electron';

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
 * Moves a timeline to a moment as a hand does, and lets go of it: gives every moment it then shows, in seconds, until
 * it shows one past `end`. It runs in the page.
 */
export const seekInPage = (timeline: Element, { end, start }: { readonly end: number; readonly start: number }) => {
  return new Promise<readonly number[]>((resolve) => {
    if (!(timeline instanceof HTMLInputElement)) {
      return;
    }

    let shown: readonly number[] = [];

    const watcher = new MutationObserver(() => {
      shown = [...shown, timeline.valueAsNumber];

      if (timeline.valueAsNumber > end) {
        watcher.disconnect();
        resolve(shown);
      }
    });

    // React hears of a value only where the element's own setter wrote it.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(timeline, `${start}`);
    timeline.dispatchEvent(
      new Event('input', {
        bubbles: true,
      }),
    );
    watcher.observe(timeline, {
      attributeFilter: ['data-part'],
    });
    timeline.dispatchEvent(
      new PointerEvent('pointerup', {
        bubbles: true,
      }),
    );
  });
};

/**
 * The folder the app keeps its files in, and the system's folder of temporary files. It runs in Electron's main
 * process.
 */
export const foldersInElectron = ({ app }: { readonly app: App }) => {
  return {
    folder: app.getPath('userData'),
    temporary: app.getPath('temp'),
  };
};

/**
 * Quits the app in a moment, since the call that asks for it closes with the app. It runs in Electron's main process.
 */
export const quitInElectron = ({ app }: { readonly app: App }) => {
  setTimeout(() => {
    app.quit();
  }, 0);
};

/**
 * Sends a form to the Launcher as the page does: gives the status of the answer. It runs in the page.
 */
export const sendInPage = ({ fields, path }: { readonly fields: { readonly [Name in string]: string }; readonly path: string }) => {
  return fetch(path, {
    body: new URLSearchParams(fields),
    method: 'POST',
  }).then((answer) => {
    return answer.status;
  });
};

/**
 * Lets something go wrong in the page that nothing there catches. It runs in the page.
 */
export const breakInPage = (message: string) => {
  setTimeout(() => {
    throw new Error(message);
  }, 0);
};

/**
 * Ends the process of the page as a crash does. It runs in Electron's main process.
 */
export const crashPageInElectron = (electron: {
  readonly BrowserWindow: {
    readonly getAllWindows: () => readonly BrowserWindow[];
  };
}) => {
  electron.BrowserWindow.getAllWindows()[0]?.webContents.forcefullyCrashRenderer();
};
