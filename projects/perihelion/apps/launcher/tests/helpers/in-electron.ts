import type { App, BrowserWindow, Screen } from 'electron';

/**
 * What a script of the page can reach beyond the page: Node, another
 * window, and a file outside the page's build. It runs in the page.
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
 * The typefaces the page brings, each with whether it was read. It runs in the page.
 */
export const typefacesInPage = (): readonly string[] => {
  return Array.from(document.fonts, ({ family, status }) => {
    return `${family}: ${status}`;
  });
};

/**
 * Moves a timeline to a moment as a screen reader does, in one step: gives every moment
 * it then shows, in seconds, until it shows one past `end`. It runs in the page.
 */
export const seekInPage = (timeline: Element, { end, start }: { readonly end: number; readonly start: number }) => {
  return new Promise<readonly number[]>((resolve) => {
    const line = timeline.closest('[data-part]');

    if (!(timeline instanceof HTMLInputElement) || line === null) {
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
    watcher.observe(line, {
      attributeFilter: ['data-part'],
    });
  });
};

/**
 * Presses the button of a page whose command is refused once more: gives how the
 * note beside it speaks from then on, until it says so. It runs in the page.
 */
export const refuseAgainInPage = (button: HTMLElement | SVGElement) => {
  return new Promise<readonly string[]>((resolve, reject) => {
    const note = document.querySelector('.note[data-tone="alert"]');

    if (!(note instanceof HTMLElement)) {
      reject(new Error('Nothing was refused before.'));

      return;
    }

    let tones: readonly string[] = [];

    const watcher = new MutationObserver(() => {
      const { tone = '' } = note.dataset;

      tones = [...tones, tone];

      if (tone === 'alert') {
        watcher.disconnect();
        resolve(tones);
      }
    });

    watcher.observe(note, {
      attributeFilter: ['data-tone'],
    });
    button.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
      }),
    );
  });
};

/**
 * How far the middle of a timeline's knob is from the edge of the light behind it, in pixels. It runs in the page.
 */
export const knobFromLight = () => {
  const knob = document.querySelector('.timeline-knob');
  const beyond = document.querySelector('.name-beyond');

  if (knob === null || beyond === null) {
    return Number.NaN;
  }

  const { left, right } = knob.getBoundingClientRect();

  return Math.abs((left + right) / 2 - beyond.getBoundingClientRect().left);
};

/**
 * Where a line of a text or a frame stands in the window, in pixels, and what it says.
 */
export interface BoxInPage {
  /**
   * The place among the page's elements of the text it is part of.
   */
  readonly block: number;
  readonly bottom: number;
  /**
   * The place among the page's elements of the group it is in, -1 where it is in none.
   */
  readonly group: number;
  readonly isUpper: boolean;
  readonly left: number;
  readonly right: number;
  /**
   * How large its letters are, in pixels, 0 for a frame.
   */
  readonly size: number;
  readonly text: string;
  readonly top: number;
}

/**
 * The selectors of what one text is, and of what one group is.
 */
interface PartsInPage {
  readonly blocks: string;
  readonly groups: string;
}

/**
 * The selectors of the frames to find, beside those of the parts they are in.
 */
interface FramesInPage extends PartsInPage {
  readonly frames: string;
}

/**
 * Every line of every text that can be read, but for the details of the notice,
 * which lie over the screen while they are asked for. It runs in the page.
 */
export const textsInPage = ({ blocks, groups }: PartsInPage): readonly BoxInPage[] => {
  const all: readonly (Element | null)[] = [...document.querySelectorAll('.window *')];
  const read = [...document.querySelectorAll('.window :not([inert] *, .unseen, .unseen *, .name *, .notice-details *, .notice-news)')];

  return read.flatMap((element) => {
    const block = all.indexOf(element.closest(blocks) ?? element);
    const group = all.indexOf(element.closest(groups));
    const { fontSize, textTransform } = getComputedStyle(element);

    return [...element.childNodes].flatMap((node) => {
      const text = node.textContent ?? '';

      if (!(node instanceof Text) || text.trim() === '') {
        return [];
      }

      const range = document.createRange();

      range.selectNodeContents(node);

      return [...range.getClientRects()].map(({ bottom, left, right, top }) => {
        return {
          block,
          bottom,
          group,
          isUpper: textTransform === 'uppercase',
          left,
          right,
          size: Number(fontSize.slice(0, -2)),
          text,
          top,
        };
      });
    });
  });
};

/**
 * The box of every such frame that is not on its way out, but for those in the
 * details of the notice, as with {@link textsInPage}. It runs in the page.
 */
export const framesInPage = ({ blocks, frames, groups }: FramesInPage): readonly BoxInPage[] => {
  const all = [...document.querySelectorAll('.window *')];

  return [...document.querySelectorAll(frames)].flatMap((element) => {
    const { bottom, left, right, top } = element.getBoundingClientRect();
    const block = element.closest(blocks) ?? element;
    const group = element.closest(groups) ?? element;

    if (element.closest('[inert], .notice-details') !== null) {
      return [];
    }

    return [
      {
        block: all.indexOf(block),
        bottom,
        group: all.indexOf(group),
        isUpper: false,
        left,
        right,
        size: 0,
        text: element.textContent,
        top,
      },
    ];
  });
};

/**
 * How far from the end of its column the name ends, in pixels, as one sentence or
 * none where no eye sees it. The face keeps about as much room beside the last
 * letter as beside the first, by which the word is moved out. It runs in the page.
 */
export const nameInPage = (): readonly string[] => {
  const [letters] = document.querySelectorAll('.name[data-place="whole"] > .name-letters-high, .name[data-place="cropped"] > .name-letters-low');
  const column = letters?.parentElement?.getBoundingClientRect();

  if (letters === undefined || column === undefined) {
    return ['there is no name'];
  }

  const drawn = document.createRange();

  drawn.selectNodeContents(letters);

  const word = drawn.getBoundingClientRect();
  // The browser spaces the last letter too, where the space is no part of the word.
  const off = word.left + word.right - Number(getComputedStyle(letters).letterSpacing.replace('px', '')) - column.left - column.right;

  return [`the name ends ${off.toFixed(1)} off its column`].filter(() => {
    return Math.abs(off) > 2;
  });
};

/**
 * Whether the window scrolls, as one sentence or none. It runs in the page.
 */
export const scrollInPage = (): readonly string[] => {
  const { clientHeight, clientWidth, scrollHeight, scrollWidth } = document.documentElement;

  if (scrollHeight <= clientHeight && scrollWidth <= clientWidth) {
    return [];
  }

  return ['the window scrolls'];
};

/**
 * Leaves the page's order to close the Stage without an answer,
 * as a Stage does that takes its time. It runs in the page.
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
 * What the poster offers, and the words over its title. It runs in the page.
 */
export const posterInPage = () => {
  return {
    controls: document.querySelectorAll('.window-screen :is(button, input)').length,
    words: [...document.querySelectorAll('.window-screen .poster-band .line')].map((line) => {
      return line.textContent;
    }),
  };
};

/**
 * Makes the page of the window as large as this. It runs in Electron's main process.
 */
export const resizeInElectron = (electron: { readonly BrowserWindow: typeof BrowserWindow }, [width, height]: readonly [number, number]) => {
  const [window] = electron.BrowserWindow.getAllWindows();

  window?.setContentSize(width, height);
};

/**
 * The folder the app keeps its files in, and the system's folder
 * of temporary files. It runs in Electron's main process.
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
