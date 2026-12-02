// The functions in this module run inside the browser page, not in Node. The capture passes each one to Playwright
// (`addInitScript`, `evaluate`, `waitForFunction`), and Playwright sends only the function's source text to the page.
// Nothing from the module's scope travels with it: an import, a module constant or another function of this module is
// undefined in the page, and the reference fails only at capture time, with a `ReferenceError`. Every function here
// therefore follows these rules:
//
// - It references no import, no module constant and no other function of the module. Type imports are fine, since
//   they are erased. What it needs arrives as JSON-serializable arguments, built on the Node side (as
//   `observePageArguments` in `prepare-page.ts` does).
// - It defines its helpers inside its own body.
// - It uses the page's own built-ins (array methods, `typeof`, `in`, `instanceof`, the DOM and the performance
//   timeline), never `effect`: `Array`, `Predicate` and the other modules do not exist in the page.
// - It returns JSON-serializable data typed `unknown`, which the Node side decodes with a Schema.
// - It keeps any state in the page itself, such as its performance marks.
//
// The exported constants are for the Node side, which passes them in as arguments. Node-side helpers belong in
// `prepare-page.ts` or the spec, never here. `studio/no-import-in-page-function` with `everyFunction` enforces the first
// rule for every function in this file. The override for this file in `vite.config.ts` turns off the rules that would
// require Effect modules or forbid the DOM.

/**
 * Name of every performance mark of `observePage`.
 */
export const OBSERVED_MARK_PREFIX = 'capture:observed';

/**
 * Name of every performance mark of `observePage` for an image that loaded or failed to load.
 */
export const IMAGE_MARK = 'capture:image';

/**
 * Name of the attribute {@link pinFixedElementsToPageEnd} keeps an element's original `style` in.
 */
export const PINNED_ATTRIBUTE = 'data-capture-pinned';

/**
 * Options of {@link observePage}: the prefix of its marks, the shortest event it records and the entry types it observes.
 */
interface ObservePageOptions {
  readonly prefix: string;
  readonly shortestEvent: number;
  readonly types: readonly string[];
}

/**
 * Records, from before the page's own scripts run, every performance entry the Web Vitals are computed from as a
 * performance mark named `prefix` whose detail is the entry's values: Largest Contentful Paint candidates, layout shifts,
 * paints, long tasks and events of 16 ms or longer. A Playwright init script runs inside the page, where neither
 * imports nor this module's constants exist, so its arguments carry what it needs and it keeps its state in the page's
 * performance timeline.
 */
export const observePage = ({ prefix, shortestEvent, types }: ObservePageOptions) => {
  /**
   * The fields of an entry that hold a value rather than an object: the attributions `toJSON` keeps, such as a layout
   * shift's sources and a long task's attribution, are DOM objects a mark cannot clone.
   */
  const valuesOf = (entry: PerformanceEntry) => {
    const json: unknown = entry.toJSON();

    if (typeof json !== 'object' || json === null) {
      return {};
    }

    return Object.fromEntries(
      Object.entries(json).filter(([, value]) => {
        return typeof value !== 'object';
      }),
    );
  };

  /**
   * Marks every entry of a list.
   */
  const mark = (list: PerformanceObserverEntryList) => {
    list.getEntries().forEach((entry) => {
      performance.mark(prefix, {
        detail: valuesOf(entry),
      });
    });
  };

  // Every type but `event` ignores `durationThreshold`, which the DOM types of TypeScript do not list yet.
  [...types, 'event'].forEach((type) => {
    const options = {
      buffered: true,
      durationThreshold: shortestEvent,
      type,
    };

    new PerformanceObserver(mark).observe(options);
  });
};

/**
 * Marks, from before the page's own scripts run, every image that loads or fails to load as a performance mark named
 * `images` whose detail is the image's address and whether it failed, so a capture can wait for an image the page
 * tries again. A Playwright init script, like `observePage`.
 */
export const observeImages = (images: string) => {
  /**
   * Marks an element with an address that loaded or failed to load.
   */
  const markLoad = ({ target, type }: Event) => {
    if (target !== null && 'src' in target) {
      performance.mark(images, {
        detail: {
          failed: type === 'error',
          src: target.src,
        },
      });
    }
  };

  document.addEventListener('error', markLoad, true);
  document.addEventListener('load', markLoad, true);
};

/**
 * The details of the page's marks named `prefix` (a mark's JSON leaves its detail out), its navigation and the resources it loaded, as the JSON of their entries, to be
 * decoded outside the page. Runs inside the page.
 */
export const readPerformance = (prefix: string) => {
  /**
   * The JSON of one entry.
   */
  const toJson = (entry: PerformanceEntry): unknown => {
    return entry.toJSON();
  };

  return {
    marks: performance.getEntriesByName(prefix, 'mark').map((mark) => {
      return {
        detail: 'detail' in mark ? mark.detail : null,
      };
    }),
    navigation: performance.getEntriesByType('navigation').map(toJson),
    resources: performance.getEntriesByType('resource').map(toJson),
  };
};

/**
 * The time since the page's navigation began, which `readPerformance` reads entries after. Runs inside the page.
 */
export const pageNow = () => {
  return performance.now();
};

/**
 * What `observePage` marked of the page's images as they loaded or failed to load, as the JSON of the marks' details,
 * to be decoded outside the page. Runs inside the page.
 */
export const readImageLoads = (images: string): unknown => {
  return performance.getEntriesByName(images, 'mark').map((mark) => {
    if (!('detail' in mark)) {
      return null;
    }

    return mark.detail;
  });
};

/**
 * The text the page shows, as the user reads it: the rendered text of its body. Runs inside the page.
 */
export const readPageText = (): unknown => {
  return document.body.innerText;
};

/**
 * Waits until the page's fonts are ready and every image, a lazy one included, is loaded and decoded, so a
 * screenshot shows the whole page as it ends up. An image that fails to load counts as settled. Runs inside the page.
 */
export const settleImages = async () => {
  await document.fonts.ready;

  const images = [...document.images];

  images.forEach((image) => {
    image.setAttribute('loading', 'eager');
  });

  await Promise.allSettled(
    images.map((image) => {
      return image.decode();
    }),
  );
};

/**
 * Moves every element fixed to the bottom of the viewport (the dock and its scrim) to where it sits when a person has
 * scrolled to the bottom of the page: from fixed to absolute, at the page's end. A full-page screenshot draws a fixed
 * element once, over the first viewport, whatever lies there; at the page's end it shows the layout a person at the
 * bottom sees. An element counts as fixed to the bottom when it is fixed, visible, shorter than half the viewport and
 * centred in its lower half; the original `style` of each moved element is kept in the attribute `attribute`, for
 * {@link unpinFixedElements}. Runs inside the page.
 */
export const pinFixedElementsToPageEnd = (attribute: string) => {
  const viewportHeight = window.innerHeight;
  const reach = document.documentElement.scrollHeight - viewportHeight;

  /**
   * Whether the element is fixed, visible, shorter than half the viewport and centred in its lower half.
   */
  const isBottomFixed = (element: HTMLElement) => {
    const style = getComputedStyle(element);

    if (style.position !== 'fixed' || style.opacity === '0') {
      return false;
    }

    const rect = element.getBoundingClientRect();

    if (rect.height === 0 || rect.height >= viewportHeight / 2) {
      return false;
    }

    return rect.top + rect.height / 2 > viewportHeight / 2 && rect.bottom <= viewportHeight;
  };

  const fixed = [...document.body.querySelectorAll<HTMLElement>('*')].filter(isBottomFixed);

  const tops = fixed.map((element) => {
    return element.getBoundingClientRect().top;
  });

  fixed.forEach((element) => {
    element.setAttribute(attribute, element.getAttribute('style') ?? '');
    element.style.setProperty('position', 'absolute');
    element.style.setProperty('bottom', 'auto');
    element.style.setProperty('top', '0px');
  });

  fixed.forEach((element, index) => {
    const origin = element.getBoundingClientRect().top + window.scrollY;

    element.style.setProperty('top', `${reach + (tops[index] ?? 0) - origin}px`);
  });
};

/**
 * Puts back the elements {@link pinFixedElementsToPageEnd} moved: their original `style` and their fixed position.
 * Runs inside the page.
 */
export const unpinFixedElements = (attribute: string) => {
  document.querySelectorAll<HTMLElement>(`[${attribute}]`).forEach((element) => {
    const style = element.getAttribute(attribute) ?? '';

    if (style === '') {
      element.removeAttribute('style');
    } else {
      element.setAttribute('style', style);
    }

    element.removeAttribute(attribute);
  });
};
