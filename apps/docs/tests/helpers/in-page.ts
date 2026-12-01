// The functions in this module run inside the browser page, not in Node: a suite passes each one to Playwright's
// `evaluate`, which sends only the function's source text to the page. Nothing from the module's scope travels with
// it, so each function references no import, no module constant and no other function of the module (type imports are
// erased and fine), defines its helpers inside its own body, uses the page's own arrays, strings and the DOM rather
// than `effect`, and returns JSON-serializable data. `studio/no-import-in-page-function` with `everyFunction` enforces
// the first rule for every function in this file; the override for this file in `vite.config.ts` turns off the rules
// that would require Effect modules.

/**
 * An element that reaches past the right edge of the viewport and is not held in by a box that scrolls or clips it: how
 * far it reaches, in CSS pixels, and enough of its tag, classes and text to find it.
 */
export interface WideElement {
  readonly description: string;
  readonly right: number;
}

/**
 * How wide a page lays out at the viewport's width, in CSS pixels.
 */
export interface PageWidth {
  readonly scrollWidth: number;
  readonly viewportWidth: number;
}

/**
 * Where the step markers of the diagram of a hook call sit in its card: the card's padding as laid out, and each
 * marker's distance from the inner edge of the card's left border, in CSS pixels.
 */
export interface MarkerInsets {
  readonly markers: readonly number[];
  readonly padding: number;
}

/**
 * The space between two wrapped lines of a step's title and of its detail in the diagram of a hook call: each one's
 * line height less its font size, in CSS pixels.
 */
export interface StepLeading {
  readonly detail: number;
  readonly title: number;
}

/**
 * How wide the page lays out, and how wide its viewport is.
 */
export const measurePageWidth = (): PageWidth => {
  return {
    scrollWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth,
  };
};

/**
 * Every element reaching past the viewport's right edge that makes the page wider: one not held in by an ancestor that
 * scrolls or clips sideways (an element positioned absolutely escapes every such ancestor below its containing block)
 * and not fixed to the viewport, which takes it and its descendants out of the page's width.
 */
export const measureWideElements = (): readonly WideElement[] => {
  const viewportWidth = document.documentElement.clientWidth;

  /**
   * Whether an ancestor of the element below the body scrolls, clips or fixes it; `escaping` while the element's
   * containing block is still above, which an ancestor that is not positioned does not clip.
   */
  const heldIn = (element: Element, escaping: boolean): boolean => {
    const parent = element.parentElement;

    if (parent === null || parent === document.body) {
      return false;
    }

    const { overflowX, position } = getComputedStyle(parent);
    const positioned = position !== 'static';

    if (position === 'fixed' || ((!escaping || positioned) && overflowX !== 'visible')) {
      return true;
    }

    return heldIn(parent, positioned ? position === 'absolute' : escaping);
  };

  return [...document.body.querySelectorAll('*')].flatMap((element) => {
    const { right } = element.getBoundingClientRect();
    const { position } = getComputedStyle(element);

    if (right <= viewportWidth || position === 'fixed' || heldIn(element, position === 'absolute')) {
      return [];
    }

    const classes = [element.tagName.toLowerCase(), ...[...element.classList].slice(0, 4)].join('.');

    return [
      {
        description: `<${classes}> "${(element.textContent ?? '').trim().slice(0, 40)}"`,
        right: Math.round(right * 10) / 10,
      },
    ];
  });
};

/**
 * Where the step markers of the diagram of a hook call (`data-step-marker` in its `data-hook-flow` card) sit in its
 * card, the card's padding read off where its first child starts; no markers when the page has no such card.
 */
export const measureMarkerInsets = (): MarkerInsets => {
  const card = document.querySelector('[data-hook-flow]');
  const content = card?.firstElementChild;

  if (card === null || content === null || content === undefined) {
    return {
      markers: [],
      padding: 0,
    };
  }

  const innerLeft = card.getBoundingClientRect().left + card.clientLeft;

  return {
    markers: [...card.querySelectorAll('[data-step-marker]')].map((marker) => {
      return marker.getBoundingClientRect().left - innerLeft;
    }),
    padding: content.getBoundingClientRect().left - innerLeft,
  };
};

/**
 * The space between the wrapped lines of each step's title and detail in the diagram of a hook call (the two
 * paragraphs after its `data-step-marker`), from their computed styles, which give both sizes in pixels (`28px`); none
 * when the page has no such diagram.
 */
export const measureStepLeading = (): readonly StepLeading[] => {
  /**
   * An element's line height less its font size, in pixels.
   */
  const leading = (element: Element | null | undefined) => {
    if (element === null || element === undefined) {
      return 0;
    }

    const { fontSize, lineHeight } = getComputedStyle(element);

    return Number(lineHeight.replace('px', '')) - Number(fontSize.replace('px', ''));
  };

  return [...document.querySelectorAll('[data-hook-flow] [data-step-marker]')].map((marker) => {
    return {
      detail: leading(marker.nextElementSibling?.nextElementSibling),
      title: leading(marker.nextElementSibling),
    };
  });
};
