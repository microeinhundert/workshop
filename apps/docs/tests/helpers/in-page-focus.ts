// The functions in this module run inside the browser page, which is sent only the source text of each: it references
// no import, constant or other function of the module and defines its helpers in its own body. The override for the
// `in-page-*.ts` modules in `vite.config.ts` says what else that changes.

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
 * The outline that marks the element with the focus, as the page draws it:
 * on the element, on its child with `data-focus-part`, or on its `::after`.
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
 * The element that has the focus and the ring that marks it, with every colour
 * that eases in at its end; none when the focus is on nothing in the page.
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
