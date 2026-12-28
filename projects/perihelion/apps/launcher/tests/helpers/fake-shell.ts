import { Array, Function, MutableRef } from 'effect';
import type { BrowserWindow, WebContents } from 'electron';

import type { LauncherShell } from '#src/app/lib/launcher-program.ts';

/**
 * Writes down what the Launcher did, in order.
 */
type RecordDeed = (deed: string) => void;

/**
 * What answers an event.
 */
type Listener = (...told: readonly unknown[]) => void;

/**
 * A listener and the event it waits for.
 */
interface Listening {
  readonly listener: Listener;
  readonly name: string;
}

/**
 * Lets an event happen, with what its listeners are told.
 */
type Tell = (name: string, ...told: readonly unknown[]) => void;

/**
 * A fake Electron, and what a person does to it.
 */
export interface FakeShell {
  /**
   * Closes the window, the only one there is.
   */
  readonly closeWindow: () => void;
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
  /**
   * Lets the app say that something happened.
   */
  readonly tellOfApp: Tell;
  /**
   * Lets the program's own process say that something happened.
   */
  readonly tellOfProcess: Tell;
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
    emit: (name: string, ...told: readonly unknown[]) => {
      Array.forEach(MutableRef.get(listening), (entry) => {
        if (entry.name === name) {
          entry.listener(...told);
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
 * What a fake page asks the system for: the camera, what is on the clipboard, and to put a text there.
 */
const PERMISSIONS = ['media', 'clipboard-read', 'clipboard-sanitized-write'];

/**
 * The part of a page that asks the system for something, each time its handlers are set.
 */
const fakeSession = (record: RecordDeed) => {
  return {
    setPermissionCheckHandler: (isGranted: (page: null, permission: string) => boolean) => {
      Array.forEach(PERMISSIONS, (permission) => {
        record(`${permission} held: ${isGranted(null, permission)}`);
      });
    },
    setPermissionRequestHandler: (answer: (page: null, permission: string, give: (isGranted: boolean) => void) => void) => {
      Array.forEach(PERMISSIONS, (permission) => {
        answer(null, permission, (isGranted) => {
          record(`${permission} given: ${isGranted}`);
        });
      });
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
    session: fakeSession(record),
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
 * A window that writes down what is done to it, around the page. The person may close it while its page loads, which
 * Electron answers by rejecting the load.
 */
export const fakeWindow = (record: RecordDeed, page: WebContents, isClosedAsItLoads = false): BrowserWindow => {
  const { emit, events } = fakeEvents();

  const window = {
    ...events,
    destroy: () => {
      record('window closed');
    },
    focus: () => {
      record('window focused');
    },
    isMinimized: Function.constTrue,
    loadURL: (address: string) => {
      record(`loaded ${address}`);

      if (isClosedAsItLoads) {
        emit('close', preventable().event);

        return Promise.reject(new Error('ERR_FAILED (-2)'));
      }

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
    quit: () => {
      emit('before-quit', preventable().event);
    },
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
 * A list of deeds, and what writes one down.
 */
const recordOfDeeds = (): Pick<FakeShell, 'deeds' | 'record'> => {
  const done = MutableRef.make<readonly string[]>([]);

  return {
    deeds: () => {
      return MutableRef.get(done);
    },
    record: (deed) => {
      MutableRef.update(done, Array.append(deed));
    },
  };
};

/**
 * An Electron whose app is the first of its kind, or the second.
 */
export const fakeShell = (isFirst: boolean): FakeShell => {
  const { deeds, record } = recordOfDeeds();
  const { app, emit } = fakeApp(isFirst);
  const { emit: tellOfProcess, events } = fakeEvents();

  return {
    closeWindow: () => {
      emit('window-all-closed', preventable().event);
    },
    deeds,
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
      // As with a page.
      process: Function.cast<typeof events, LauncherShell['process']>(events),
      protocol: fakeProtocol(record),
    },
    tellOfApp: emit,
    tellOfProcess,
  };
};
