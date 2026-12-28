// The functions in this module run inside the browser page, not in Node: a suite passes each one to Playwright's
// `evaluate`, which sends only the function's source text to the page. Nothing from the module's scope travels with
// it, so each function references no import, no module constant and no other function of the module (type imports are
// erased and fine), defines its helpers inside its own body, uses the page's own arrays, strings and the DOM rather
// than `effect`, and returns JSON-serializable data. `house/no-import-in-page-function` with `everyFunction` enforces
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
 * Every table of the page, and the command the landing page starts with, that is cut at the edge of its own box and
 * shows the rest only when scrolled sideways, by its first words.
 */
export const measureCutOff = (): readonly string[] => {
  const boxes = [...document.querySelectorAll('.prose table')].map((table) => {
    return table.parentElement;
  });

  return [...boxes, document.querySelector('header .fd-scroll-container')].flatMap((box) => {
    if (box === null || box.scrollWidth <= box.clientWidth) {
      return [];
    }

    return [`"${box.textContent.trim().slice(0, 40)}" is ${box.scrollWidth} px wide in ${box.clientWidth} px`];
  });
};

/**
 * A character of some code: where it stands, in CSS pixels, and the box whose lines it stands on.
 */
interface Letter {
  readonly box: Element;
  readonly place: DOMRect;
}

/**
 * Every name in the landing page's code, the command it starts with and the lines of its demo, that breaks although a
 * line holds it whole: a stretch without a space that ends at an equals sign, or, where that is wider than its line,
 * its pieces up to each slash. The code a caption quotes is part of a sentence and left out. A page that shows no code
 * is named too, since nothing would be measured on it.
 */
export const measureSplitWords = (): readonly string[] => {
  /**
   * The texts inside a node, in their order.
   */
  const textsIn = (node: Node): readonly Text[] => {
    if (node instanceof Text) {
      return [node];
    }

    return [...node.childNodes].flatMap(textsIn);
  };

  /**
   * The nearest box around an element's text that is no part of a line itself, whose room its lines have.
   */
  const lineBox = (element: Element): Element => {
    if (!getComputedStyle(element).display.startsWith('inline') || element.parentElement === null) {
      return element;
    }

    return lineBox(element.parentElement);
  };

  /**
   * How wide the lines in a box are, in CSS pixels.
   */
  const lineWidth = (box: Element): number => {
    const { paddingLeft, paddingRight } = getComputedStyle(box);

    return box.clientWidth - Number(paddingLeft.replace('px', '')) - Number(paddingRight.replace('px', ''));
  };

  /**
   * The characters of some code: where each stands, and the box whose lines it stands on.
   */
  const lettersOf = (code: Element): readonly Letter[] => {
    return textsIn(code).flatMap((text) => {
      const box = lineBox(text.parentElement ?? code);

      return text.data.split('').map((_, index) => {
        const range = document.createRange();

        range.setStart(text, index);
        range.setEnd(text, index + 1);

        return {
          box,
          place: range.getBoundingClientRect(),
        };
      });
    });
  };

  /**
   * The stretches of a text that a pattern finds, each with the characters it stands in.
   */
  const stretches = (text: string, letters: readonly Letter[], pattern: RegExp) => {
    return [...text.matchAll(pattern)].map(({ 0: stretch, index }) => {
      return {
        letters: letters.slice(index, index + stretch.length),
        stretch,
      };
    });
  };

  /**
   * How wide a stretch is, how wide the line it stands on is, and whether it breaks. Text that runs on in another box
   * without a space is another stretch, so what lies in two boxes does not break.
   */
  const measure = (letters: readonly Letter[]) => {
    const [first] = letters;

    if (first === undefined) {
      return {
        breaks: false,
        line: 0,
        width: 0,
      };
    }

    return {
      breaks:
        letters.every(({ box }) => {
          return box === first.box;
        }) &&
        letters.some(({ place }) => {
          return Math.abs(place.top - first.place.top) > first.place.height / 2;
        }),
      line: lineWidth(first.box),
      width: letters.reduce((sum, { place }) => {
        return sum + place.width;
      }, 0),
    };
  };

  const codes = [...document.querySelectorAll('header code, figure code:not(figcaption code)')];

  if (codes.length === 0) {
    return ['the page shows no code in its header or in a figure'];
  }

  return codes.flatMap((code) => {
    return (
      stretches(code.textContent, lettersOf(code), /[^\s=]*=|[^\s=]+/gu)
        // A name wider than its line may break after a slash, so its pieces are what must stay whole.
        .flatMap((name) => {
          const { line, width } = measure(name.letters);

          if (width <= line) {
            return [name];
          }

          return stretches(name.stretch, name.letters, /[^/]*\/|[^/]+/gu);
        })
        .flatMap(({ letters, stretch }) => {
          const { breaks, line, width } = measure(letters);

          if (!breaks || width > line) {
            return [];
          }

          return [`"${stretch}" breaks, though it is ${Math.round(width)} px wide on a line of ${Math.round(line)} px`];
        })
    );
  });
};

/**
 * A box on the screen, by its edges, in CSS pixels.
 */
export interface ScreenBox {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

/**
 * The outline that marks the element with the focus, as the page draws it: on the element, on its child with
 * `data-focus-part`, or on its `::after`.
 */
export interface DrawnRing {
  /** The box it is drawn round. */
  readonly box: ScreenBox;
  /** Its colour and the project's colour for it, each as red, green and blue. */
  readonly color: readonly number[];
  readonly expectedColor: readonly number[];
  /** How far outside the box it lies, in CSS pixels. */
  readonly offset: number;
  /** The radius of the box's corners, in CSS pixels. */
  readonly radius: number;
  /** The shadow of the element with the focus, which may draw a ring too. */
  readonly shadow: string;
  /** Its style and its width in CSS pixels, as CSS has them. */
  readonly style: string;
  readonly width: number;
}

/**
 * The element that has the focus.
 */
export interface FocusedStop {
  /** What is painted behind the ring, as red, green and blue. */
  readonly behind: readonly number[];
  /** The boxes around the element that clip what reaches past them. */
  readonly clips: readonly ScreenBox[];
  /** Its tag, role and text, enough to find it. */
  readonly description: string;
  readonly ring: DrawnRing;
}

/**
 * The element that has the focus and the ring that marks it, with every colour that eases in at its end; none when the
 * focus is on nothing in the page.
 */
export const measureFocus = (): FocusedStop | null => {
  const focused = document.activeElement;

  if (!(focused instanceof HTMLElement) || focused === document.body) {
    return null;
  }

  document.getAnimations().forEach((animation) => {
    if (animation instanceof CSSTransition) {
      animation.finish();
    }
  });

  /**
   * A length of a computed style, which is in pixels, as a number.
   */
  const pixels = (length: string): number => {
    return Number(length.replace('px', ''));
  };

  /**
   * What the given colours, painted one over the other on white, leave.
   */
  const painted = (colors: readonly string[]): readonly number[] => {
    const canvas = new OffscreenCanvas(1, 1).getContext('2d');

    if (canvas === null) {
      return [];
    }

    ['white', ...colors].forEach((color) => {
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
    });

    return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };

  /**
   * The elements around an element, the outermost first.
   */
  const around = (element: Element): readonly Element[] => {
    if (element.parentElement === null) {
      return [];
    }

    return [...around(element.parentElement), element.parentElement];
  };

  /**
   * Where the ring is drawn: the box it goes round, its style, and whether it lies inside the element.
   */
  const drawn = () => {
    const marked = focused.querySelector(':scope > [data-focus-part]') ?? focused;
    const over = getComputedStyle(focused, '::after');
    const isOver = over.content !== 'none' && over.outlineStyle !== 'none';
    const outline = isOver ? over : getComputedStyle(marked);
    const outer = marked.getBoundingClientRect();

    return {
      box: isOver ? new DOMRect(outer.left + focused.clientLeft + pixels(over.left), outer.top + focused.clientTop + pixels(over.top), pixels(over.width), pixels(over.height)) : outer,
      isInside: isOver || marked !== focused || pixels(outline.outlineOffset) < 0,
      style: outline,
    };
  };

  const { box, isInside, style } = drawn();

  return {
    behind: painted(
      [...around(focused), ...(isInside ? [focused] : [])].map((element) => {
        return getComputedStyle(element).backgroundColor;
      }),
    ),
    clips: around(focused)
      .filter((element) => {
        return element !== document.documentElement && element !== document.body && getComputedStyle(element).overflow !== 'visible';
      })
      .map((element) => {
        const { bottom, left, right, top } = element.getBoundingClientRect();

        return {
          bottom,
          left,
          right,
          top,
        };
      }),
    description: `<${focused.tagName.toLowerCase()}> "${focused.textContent.trim().slice(0, 40)}"`,
    ring: {
      box: {
        bottom: box.bottom,
        left: box.left,
        right: box.right,
        top: box.top,
      },
      color: painted([style.outlineColor]),
      expectedColor: painted([getComputedStyle(focused).getPropertyValue('--color-fd-ring')]),
      offset: pixels(style.outlineOffset),
      radius: pixels(style.borderTopLeftRadius),
      shadow: getComputedStyle(focused).boxShadow,
      style: style.outlineStyle,
      width: pixels(style.outlineWidth),
    },
  };
};
