import { Array, Number, Option, pipe, Predicate, Record, Result, Tuple } from 'effect';
import { type CSSProperties, type ReactElement, useCallback } from 'react';

import { HeldLauncher } from '#.storybook/held-launcher.tsx';
import { TOKEN_GROUPS } from '#.storybook/token-groups.ts';
import { useMeasured } from '#.storybook/use-measured.ts';

import '#.storybook/miniature.css';

/**
 * A place on the screen, in pixels of the Launcher's window.
 */
interface Place {
  readonly height: number;
  readonly left: number;
  readonly top: number;
  readonly width: number;
}

/**
 * Something marked on the screen: a space between two elements, a group, or a line they stand on.
 */
export interface Mark {
  /**
   * The element it begins at, as a selector.
   */
  readonly from: string;
  readonly look: 'group' | 'line' | 'space';
  /**
   * What is marked, given where the two elements are.
   */
  readonly place: (from: DOMRect, to: DOMRect) => DOMRect;
  readonly to: string;
}

/**
 * What tokens would be worth in place of what they are, by their names.
 */
export type OtherTokens = {
  readonly [Key in string]: string;
};

/**
 * Props of {@link Miniature}.
 */
interface MiniatureProps {
  /**
   * Whether only its light and dark can be seen, as when one looks at it with half-closed eyes.
   */
  readonly isBlurred?: boolean;
  readonly marks?: readonly Mark[];
  /**
   * What the tokens of the layout would be worth in place of what they are.
   */
  readonly otherTokens?: {
    readonly [key: string]: string;
  };
  /**
   * The screen, by its name in the list the test of the layout measures.
   */
  readonly screen: string;
  /**
   * How large the marked part is shown, in parts of its real size. The whole screen is shown where none is given.
   */
  readonly zoom?: number;
}

/**
 * How the window is laid into its frame.
 */
interface Layout {
  /**
   * How high the frame has to be for all of the window.
   */
  readonly height: number;
  readonly left: number;
  readonly places: readonly Place[];
  readonly scale: number;
  readonly top: number;
}

/**
 * The layout before anything is measured.
 */
const UNMEASURED: Layout = {
  height: 0,
  left: 0,
  places: [],
  scale: 0.25,
  top: 0,
};

/**
 * No mark, always the same list, so that nothing is measured anew for it.
 */
const NO_MARKS: readonly Mark[] = [];

/**
 * The words that begin the names of the tokens a screen is laid out by.
 */
const LAYOUT_TOKEN = /^--(?:space|page|name)-/u;

/**
 * The tokens of the layout as the stylesheet defines them. One that is made of another is only worth something else
 * where both are defined anew.
 */
const LAYOUT_TOKENS = pipe(
  TOKEN_GROUPS,
  Array.flatMap(({ tokens }) => {
    return tokens;
  }),
  Array.filterMap((token) => {
    if (!LAYOUT_TOKEN.test(token.name)) {
      return Result.failVoid;
    }

    return Result.succeed(Tuple.make(token.name, token.value));
  }),
  Record.fromEntries,
);

/**
 * The place that holds both of these.
 */
const around = (former: DOMRect, latter: DOMRect): DOMRect => {
  const left = Number.min(former.left, latter.left);
  const top = Number.min(former.top, latter.top);

  return new DOMRect(left, top, Number.max(former.right, latter.right) - left, Number.max(former.bottom, latter.bottom) - top);
};

/**
 * Marks elements as one group: everything from one to the other, or one alone.
 */
export const group = (from: string, to = from): Mark => {
  return {
    from,
    look: 'group',
    place: around,
    to,
  };
};

/**
 * Marks the space from one element down to another.
 */
export const below = (from: string, to: string): Mark => {
  return {
    from,
    look: 'space',
    place: (upper, lower) => {
      return new DOMRect(upper.left, upper.bottom, Number.min(upper.width, lower.width), lower.top - upper.bottom);
    },
    to,
  };
};

/**
 * Marks the space from one element to another beside it.
 */
export const beside = (from: string, to: string): Mark => {
  return {
    from,
    look: 'space',
    place: (former, latter) => {
      const { height, top } = around(former, latter);

      return new DOMRect(former.right, top, latter.left - former.right, height);
    },
    to,
  };
};

/**
 * Marks the line on which an element begins, over the whole height of the window.
 */
export const edgeOf = (from: string): Mark => {
  return {
    from,
    look: 'line',
    place: ({ left }, { height, top }) => {
      return new DOMRect(left, top, 0, height);
    },
    to: '.window',
  };
};

/**
 * Where an element of the window is. One that is not there is a mistake in a mark.
 */
const placeOf = (window: Element, selector: string): DOMRect => {
  return Option.getOrThrow(Option.fromNullishOr(window.querySelector(selector))).getBoundingClientRect();
};

/**
 * The places of the marks in the window, as if it were shown in its real size.
 */
const placesIn = (window: Element, scale: number, marks: readonly Mark[]): readonly Place[] => {
  const { left, top } = window.getBoundingClientRect();

  return Array.map(marks, ({ from, place, to }) => {
    const marked = place(placeOf(window, from), placeOf(window, to));

    return {
      height: marked.height / scale,
      left: (marked.left - left) / scale,
      top: (marked.top - top) / scale,
      width: marked.width / scale,
    };
  });
};

/**
 * Where the window begins, so that the middle of what is marked is in the middle of the frame, and nothing beyond the
 * window is.
 */
const startOf = (frame: number, window: number, middle: number): number => {
  return Number.clamp(frame / 2 - middle, {
    maximum: 0,
    minimum: Number.min(0, frame - window),
  });
};

/**
 * Lays the window into its frame.
 */
const layoutIn = (frame: HTMLElement, marks: readonly Mark[], zoom: number | undefined): Layout => {
  const window = Option.getOrThrow(Option.fromNullishOr(frame.firstElementChild));
  const { height, width } = frame.getBoundingClientRect();
  const places = placesIn(window, window.getBoundingClientRect().width / innerWidth, marks);

  if (Predicate.isUndefined(zoom)) {
    return {
      height: (width / innerWidth) * innerHeight,
      left: 0,
      places,
      scale: width / innerWidth,
      top: 0,
    };
  }

  const marked = Array.map(places, (place) => {
    return new DOMRect(place.left, place.top, place.width, place.height);
  });

  const all = Array.reduce(marked, Option.getOrThrow(Array.head(marked)), around);

  return {
    height,
    left: startOf(width, innerWidth * zoom, Number.min((all.left + all.width / 2) * zoom, all.left * zoom + width / 2)),
    places,
    scale: zoom,
    top: startOf(height, innerHeight * zoom, (all.top + all.height / 2) * zoom),
  };
};

/**
 * Props of {@link Marks}.
 */
interface MarksProps {
  readonly marks: readonly Mark[];
  readonly places: readonly Place[];
}

/**
 * The marks on a screen, each at its place.
 */
const Marks = ({ marks, places }: MarksProps): readonly ReactElement[] => {
  return Array.map(marks, ({ from, look }, index) => {
    return <div className="miniature-mark" data-look={look} key={from} style={places[index]} />;
  });
};

/**
 * Lays the window into its frame, and again whenever the frame changes.
 */
const useLayout = (marks: readonly Mark[], zoom: number | undefined) => {
  return useMeasured(
    UNMEASURED,
    useCallback(
      (frame) => {
        return layoutIn(frame, marks, zoom);
      },
      [marks, zoom],
    ),
  );
};

/**
 * How high the frame is: as high as the whole window, or, where it shows a part, as its stylesheet says.
 */
const frameStyle = ({ height }: Layout, zoom: number | undefined): CSSProperties => {
  if (Predicate.isNotUndefined(zoom)) {
    return {};
  }

  return {
    blockSize: height,
  };
};

/**
 * How the window lies in its frame, and what the tokens it is laid out by are worth in it.
 */
const windowStyle = ({ left, scale, top }: Layout, otherTokens: OtherTokens): CSSProperties => {
  return {
    ...LAYOUT_TOKENS,
    ...otherTokens,
    transform: `translate(${left}px, ${top}px) scale(${scale})`,
  };
};

/**
 * A screen of the Launcher made small, to look at and not to work with: the same views as in the app, laid out for the
 * window this page is in.
 */
export const Miniature = ({ isBlurred = false, marks = NO_MARKS, otherTokens = {}, screen, zoom }: MiniatureProps): ReactElement => {
  const { ref, value: layout } = useLayout(marks, zoom);

  return (
    <div aria-hidden className="miniature" inert ref={ref} style={frameStyle(layout, zoom)}>
      <div className="miniature-window" data-blurred={isBlurred} style={windowStyle(layout, otherTokens)}>
        <HeldLauncher screen={screen} />
        <Marks marks={marks} places={layout.places} />
      </div>
    </div>
  );
};
