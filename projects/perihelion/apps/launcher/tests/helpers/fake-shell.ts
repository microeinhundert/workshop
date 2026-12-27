import { Array, Function, MutableRef } from 'effect';
import type { BrowserWindow, WebContents } from 'electron';

import type { LauncherShell } from '#src/app/lib/launcher-program.ts';

/**
 * Writes down what the Launcher did, in order.
 */
type RecordDeed = (deed: string) => void;

/**
 * What the Launcher reads of an event of Electron's, and does to it.
 */
interface FakeEvent {
  readonly preventDefault: () => void;
  readonly url: string;
}

/**
 * What answers an event.
 */
type Listener = (event: FakeEvent) => void;

/**
 * A listener and the event it waits for.
 */
interface Listening {
  readonly listener: Listener;
  readonly name: string;
}

/**
 * A fake Electron, and what a person does to it.
 */
export interface FakeShell {
  /**
   * What the Launcher and the test did, in order.
   */
  readonly deeds: () => readonly string[];
  /**
   * Quits the app: gives whether the Launcher held it back.
   */
  readonly quit: () => boolean;
  readonly record: RecordDeed;
  /**
   * Opens the Launcher once more.
   */
  readonly reopen: () => void;
  readonly shell: LauncherShell;
}

/**
 * The part of Electron's objects that takes listeners and lets them go.
 */
const listenersOf = (listening: MutableRef.MutableRef<readonly Listening[]>) => {
  /**
   * Adds a listener.
   */
  const on = (name: string, listener: Listener) => {
    MutableRef.update(
      listening,
      Array.append({
        listener,
        name,
      }),
    );
  };

  return {
    off: (name: string, listener: Listener) => {
      MutableRef.update(
        listening,
        Array.filter((entry) => {
          return entry.name !== name || entry.listener !== listener;
        }),
      );
    },
    on,
    once: on,
  };
};

/**
 * The part of Electron's objects that hands out events, and what lets one happen.
 */
const fakeEvents = () => {
  const listening = MutableRef.make<readonly Listening[]>([]);

  return {
    emit: (name: string, event: FakeEvent) => {
      Array.forEach(MutableRef.get(listening), (entry) => {
        if (entry.name === name) {
          entry.listener(event);
        }
      });
    },
    events: listenersOf(listening),
  };
};

/**
 * An event the Launcher may prevent, which goes to the address.
 */
export const preventable = (url = '') => {
  const isPrevented = MutableRef.make(false);

  return {
    event: {
      preventDefault: () => {
        MutableRef.set(isPrevented, true);
      },
      url,
    },
    isPrevented: () => {
      return MutableRef.get(isPrevented);
    },
  };
};

/**
 * A page that opens nothing: what it asks for is asked of the handlers the Launcher gave it, which `record` tells of.
 */
export const fakePage = (record: RecordDeed) => {
  const { emit, events } = fakeEvents();

  const page = {
    ...events,
    session: {
      setPermissionCheckHandler: (isGranted: () => boolean) => {
        record(`permission held: ${isGranted()}`);
      },
      setPermissionRequestHandler: (answer: (page: null, permission: string, give: (isGranted: boolean) => void) => void) => {
        answer(null, 'media', (isGranted) => {
          record(`permission given: ${isGranted}`);
        });
      },
    },
    setWindowOpenHandler: (
      answer: () => {
        readonly action: string;
      },
    ) => {
      record(`new window: ${answer().action}`);
    },
  };

  return {
    emit,
    // Electron makes its own pages, so a fake one is never of its class.
    page: Function.cast<typeof page, WebContents>(page),
  };
};

/**
 * A window that writes down what is done to it, around the page.
 */
export const fakeWindow = (record: RecordDeed, page: WebContents): BrowserWindow => {
  const window = {
    ...fakeEvents().events,
    destroy: () => {
      record('window closed');
    },
    focus: () => {
      record('window focused');
    },
    isMinimized: Function.constTrue,
    loadURL: (address: string) => {
      record(`loaded ${address}`);

      return Promise.resolve();
    },
    restore: () => {
      record('window restored');
    },
    show: () => {
      record('window shown');
    },
    webContents: page,
  };

  // As with a page.
  return Function.cast<typeof window, BrowserWindow>(window);
};

/**
 * The protocols of an Electron that never asks for a page.
 */
const fakeProtocol = (record: RecordDeed): LauncherShell['protocol'] => {
  return {
    handle: (scheme) => {
      record(`${scheme} answered`);
    },
    unhandle: (scheme) => {
      record(`${scheme} closed`);
    },
  };
};

/**
 * An app that is ready, and is the first of its kind or the second.
 */
const fakeApp = (isFirst: boolean) => {
  const { emit, events } = fakeEvents();

  const app = {
    ...events,
    quit: Function.constVoid,
    requestSingleInstanceLock: Function.constant(isFirst),
    whenReady: () => {
      return Promise.resolve();
    },
  };

  return {
    // As with a page.
    app: Function.cast<typeof app, LauncherShell['app']>(app),
    emit,
  };
};

/**
 * An Electron whose app is the first of its kind, or the second.
 */
export const fakeShell = (isFirst: boolean): FakeShell => {
  const done = MutableRef.make<readonly string[]>([]);
  const { app, emit } = fakeApp(isFirst);

  /**
   * Writes a deed down.
   */
  const record: RecordDeed = (deed) => {
    MutableRef.update(done, Array.append(deed));
  };

  return {
    deeds: () => {
      return MutableRef.get(done);
    },
    quit: () => {
      const { event, isPrevented } = preventable();

      emit('before-quit', event);

      return isPrevented();
    },
    record,
    reopen: () => {
      emit('second-instance', preventable().event);
    },
    shell: {
      app,
      openWindow: () => {
        return fakeWindow(record, fakePage(Function.constVoid).page);
      },
      protocol: fakeProtocol(record),
    },
  };
};
