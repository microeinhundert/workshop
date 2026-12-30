import { Effect, Function } from 'effect';
import type { BrowserWindow, BrowserWindowConstructorOptions, Event, WebContents } from 'electron';

import { isLauncherAddress, LAUNCHER_PAGE } from '#src/app/lib/launcher-address.ts';
import { crashOnRejection } from '#src/shared/lib/crash-on-rejection.ts';

/**
 * The Launcher's window. Its page is a web page and nothing more: it
 * reaches neither Node nor Electron, and no script runs before its own.
 */
export const WINDOW_OPTIONS: BrowserWindowConstructorOptions = {
  autoHideMenuBar: true,
  backgroundColor: '#0a0a0b',
  fullscreenable: false,
  height: 720,
  // The poster is made for the sizes between these, and for no other. On
  // Linux a window manager may zoom the window past the largest all the same.
  maxHeight: 900,
  maxWidth: 1440,
  minHeight: 600,
  minWidth: 960,
  show: false,
  title: 'Perihelion',
  titleBarOverlay: {
    color: '#00000000',
    // The page leaves this height to the window's own buttons, and begins below it.
    height: 48,
    symbolColor: '#ffffff',
  },
  titleBarStyle: 'hidden',
  // The Mac draws each button 1 px right of its place and 2 px below it, so
  // the first one stands 18 px from the window's left edge and from its top.
  trafficLightPosition: {
    x: 17,
    y: 16,
  },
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
 * What the page may ask the system for: to put a text on the
 * clipboard, which copies the versions. It never reads what is there.
 */
const GRANTED_PERMISSION = 'clipboard-sanitized-write';

/**
 * Keeps a page where it is: it opens no window, goes to no address but the Launcher's own, holds no other page, and is
 * granted nothing it asks the system for but to copy a text.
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
  page.session.setPermissionCheckHandler((_page, permission) => {
    return permission === GRANTED_PERMISSION;
  });
  page.session.setPermissionRequestHandler((_page, permission, answer) => {
    answer(permission === GRANTED_PERMISSION);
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
 * Opens the Launcher's window with its page for the scope, and shows it once the
 * page has something to show. A page that does not load is a defect of the build.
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
