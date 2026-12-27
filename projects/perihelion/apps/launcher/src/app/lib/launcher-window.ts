import { Effect, Function } from 'effect';
import type { BrowserWindow, BrowserWindowConstructorOptions, Event, WebContents } from 'electron';

import { isLauncherAddress, LAUNCHER_PAGE } from '#src/app/lib/launcher-address.ts';
import { crashOnRejection } from '#src/shared/lib/crash-on-rejection.ts';

/**
 * The Launcher's window. Its page is a web page and nothing more: it reaches neither Node nor Electron, and no script
 * runs before its own.
 */
export const WINDOW_OPTIONS: BrowserWindowConstructorOptions = {
  autoHideMenuBar: true,
  backgroundColor: '#0c080a',
  height: 720,
  minHeight: 560,
  minWidth: 760,
  show: false,
  title: 'Perihelion',
  titleBarOverlay: {
    color: '#00000000',
    // The page centres the window's name in this height, beside the window's own buttons.
    height: 48,
    symbolColor: '#ffffff',
  },
  titleBarStyle: 'hidden',
  webPreferences: {
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    // The spelling checker would fetch its dictionaries from the internet.
    spellcheck: false,
  },
  width: 1152,
};

/**
 * What a navigation says of itself before it happens.
 */
type Navigation = Event<{
  readonly url: string;
}>;

/**
 * Stops a navigation to any address but the Launcher's own.
 */
const refuseForeign = (navigation: Navigation) => {
  if (!isLauncherAddress(navigation.url)) {
    navigation.preventDefault();
  }
};

/**
 * Keeps a page where it is: it opens no window, goes to no address but the Launcher's own, holds no other page, and is
 * granted nothing it asks the system for.
 */
const guardPage = (page: WebContents) => {
  page.setWindowOpenHandler(
    Function.constant({
      action: 'deny',
    }),
  );
  page.on('will-frame-navigate', refuseForeign);
  page.on('will-redirect', refuseForeign);
  page.on('will-attach-webview', (attachment) => {
    attachment.preventDefault();
  });
  page.session.setPermissionCheckHandler(Function.constFalse);
  page.session.setPermissionRequestHandler((_page, _permission, answer) => {
    answer(false);
  });
};

/**
 * Waits until the person closes the window.
 */
const closed = (window: BrowserWindow) => {
  return Effect.callback<void>((resume) => {
    /**
     * Ends the wait.
     */
    const end = () => {
      resume(Effect.void);
    };

    window.once('close', end);

    return Effect.sync(() => {
      window.off('close', end);
    });
  });
};

/**
 * Opens the Launcher's window with its page for the scope, and shows it once the page has something to show. A page
 * that does not load is a defect of the build.
 */
export const launcherWindow = Effect.fn('launcherWindow')(function* (openWindow: () => BrowserWindow) {
  const window = yield* Effect.acquireRelease(Effect.sync(openWindow), (opened) => {
    return Effect.sync(() => {
      opened.destroy();
    });
  });

  guardPage(window.webContents);
  window.once('ready-to-show', () => {
    window.show();
  });

  const loaded = crashOnRejection(() => {
    return window.loadURL(LAUNCHER_PAGE);
  });

  // Electron rejects the load of a window that the person closes meanwhile, which is no defect.
  yield* Effect.raceFirst(closed(window), loaded);

  return window;
});

/**
 * Brings the window to the front, out of the dock or the taskbar where it was put away.
 */
export const showWindow = (window: BrowserWindow): void => {
  if (window.isMinimized()) {
    window.restore();
  }

  window.show();
  window.focus();
};
