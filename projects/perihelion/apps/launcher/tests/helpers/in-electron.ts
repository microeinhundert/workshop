import type { App, BrowserWindow, Screen } from 'electron';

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
 * How far the middle of a timeline's knob is from the edge of the light behind it, in pixels. No style of the knob can
 * be read, so its width is what the timeline is wider by than the name. It runs in the page.
 */
export const knobFromLight = (timeline: Element) => {
  const name = timeline.parentElement;
  const shade = timeline.previousElementSibling;

  if (!(timeline instanceof HTMLInputElement) || name === null || shade === null) {
    return Number.NaN;
  }

  const { left, width } = timeline.getBoundingClientRect();
  const knob = width - name.getBoundingClientRect().width;
  const middle = left + knob / 2 + (timeline.valueAsNumber / Number(timeline.max)) * (width - knob);

  return Math.abs(middle - shade.getBoundingClientRect().left);
};

/**
 * The words and buttons of the screen that stand out of the window, or in the strip at its upper edge where the
 * window's own buttons are. It runs in the page.
 */
export const outOfWindow = (strip: number) => {
  return [...document.querySelectorAll('.panel h1, .panel p, .panel button')].flatMap((part) => {
    const { bottom, left, right, top } = part.getBoundingClientRect();

    if (left >= 0 && top >= strip && right <= innerWidth && bottom <= innerHeight) {
      return [];
    }

    return [part.textContent];
  });
};

/**
 * The words and buttons of the reports and of the screen that stand out of the window or on one another. It runs in the
 * page.
 */
export const reportsOutOfPlace = () => {
  // Each text by itself: one that needs more room than there is runs out of the box that holds them.
  const parts = [...document.querySelectorAll('.reports > :not(.reports-words), .reports-words > *, .panel:not(.panel-refusal) > *')].map((part) => {
    const { bottom, left, right, top } = part.getBoundingClientRect();

    return {
      bottom,
      left,
      right,
      text: part.textContent,
      top,
    };
  });

  return parts.flatMap(({ bottom, left, right, text, top }, index) => {
    const isCovered = parts.slice(index + 1).some((other) => {
      return left < other.right && other.left < right && top < other.bottom && other.top < bottom;
    });

    if (!isCovered && left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight) {
      return [];
    }

    return [text];
  });
};

/**
 * Leaves the page's order to close the Stage without an answer, as a Stage does that takes its time. It runs in the
 * page.
 */
export const holdStopInPage = () => {
  const page = document.defaultView;

  if (page === null) {
    return;
  }

  const send = page.fetch.bind(page);

  page.fetch = (input, init) => {
    const { url } = new Request(input, init);

    if (url.includes('/stage/stop')) {
      return Promise.withResolvers<Response>().promise;
    }

    return send(input, init);
  };
};

/**
 * What the screen offers and where the words that explain it stand. It runs in the page.
 */
export const screenInPage = () => {
  const words = [...document.querySelectorAll('.panel:not(.panel-leaving) > .panel-text')].filter((part) => {
    return part.checkVisibility({
      visibilityProperty: true,
    });
  });

  const name = document.querySelector('.name-word');

  return {
    controls: document.querySelectorAll('main > .panel:not(.panel-leaving) :is(button, input)').length,
    isNameCovered: words.some((part) => {
      return name !== null && part.getBoundingClientRect().top < name.getBoundingClientRect().bottom;
    }),
    words: words.map((part) => {
      return part.textContent;
    }),
  };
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
 * Makes the window as small as it goes. It runs in Electron's main process.
 */
export const shrinkInElectron = (electron: { readonly BrowserWindow: typeof BrowserWindow }) => {
  const [window] = electron.BrowserWindow.getAllWindows();

  window?.setSize(1, 1);
};

/**
 * The width and height the window takes where it is asked to be far too large, far too small, and then zoomed, and what
 * the screen has room for. It runs in Electron's main process.
 */
export const sizesInElectron = (electron: { readonly BrowserWindow: typeof BrowserWindow; readonly screen: Screen }) => {
  const { height, width } = electron.screen.getPrimaryDisplay().workAreaSize;

  return electron.BrowserWindow.getAllWindows().map((window) => {
    window.setSize(5000, 5000);

    const largest = window.getSize();

    window.setSize(1, 1);

    const smallest = window.getSize();

    window.maximize();

    return {
      largest,
      room: {
        height,
        width,
      },
      smallest,
      zoomed: window.getSize(),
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
