// The functions in this module run inside the browser page, which is sent only the source text of each: it references
// no import, constant or other function of the module and defines its helpers in its own body. The override for the
// `in-page-*.ts` modules in `vite.config.ts` says what else that changes.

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
  const isHeldIn = (element: Element, escaping: boolean): boolean => {
    const parent = element.parentElement;

    if (parent === null || parent === document.body) {
      return false;
    }

    const { overflowX, position } = getComputedStyle(parent);
    const positioned = position !== 'static';

    if (position === 'fixed' || ((!escaping || positioned) && overflowX !== 'visible')) {
      return true;
    }

    return isHeldIn(parent, positioned ? position === 'absolute' : escaping);
  };

  return [...document.body.querySelectorAll('*')].flatMap((element) => {
    const { right } = element.getBoundingClientRect();
    const { position } = getComputedStyle(element);

    if (right <= viewportWidth || position === 'fixed' || isHeldIn(element, position === 'absolute')) {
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
 * Every table of the page, and the command the landing page starts with, that is cut at the edge of its own box and
 * shows the rest only when scrolled sideways, by its first words. A table is measured with its letters set a little
 * wider, by more than one machine draws them wider than another, so one that fits by a pixel here and is cut there is
 * found on both.
 */
export const measureCutOff = (): readonly string[] => {
  /**
   * What is said of a box that is narrower than what it holds.
   */
  const cutText = (box: Element | null, condition: string): readonly string[] => {
    if (box === null || box.scrollWidth <= box.clientWidth) {
      return [];
    }

    return [`"${box.textContent.trim().slice(0, 40)}" is ${box.scrollWidth} px wide in ${box.clientWidth} px${condition}`];
  };

  const tables = [...document.querySelectorAll<HTMLElement>('.prose table')].flatMap((table) => {
    table.style.setProperty('letter-spacing', '0.03em');

    const cut = cutText(table.parentElement, ', its letters 0.03em wider');

    table.style.removeProperty('letter-spacing');

    return cut;
  });

  return [...tables, ...cutText(document.querySelector('header .fd-scroll-container'), '')];
};
