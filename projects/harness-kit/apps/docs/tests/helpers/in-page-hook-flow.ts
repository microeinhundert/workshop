// The functions in this module run inside the browser page, not in Node: a suite passes each one to Playwright's
// `evaluate`, which sends only the function's source text to the page. Nothing from the module's scope travels with
// it, so each function references no import, no module constant and no other function of the module (type imports are
// erased and fine), defines its helpers inside its own body, uses the page's own arrays, strings and the DOM rather
// than `effect`, and returns JSON-serializable data. `house/no-import-in-page-function` with `everyFunction` enforces
// the first rule for every function in this file; the override for this file in `vite.config.ts` turns off the rules
// that would require Effect modules.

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
