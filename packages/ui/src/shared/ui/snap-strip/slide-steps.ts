import { Function, Match, MutableRef, Number, Option, pipe, Predicate } from 'effect';

/**
 * The attribute of an arrow that steps the strip, holding how many slides it steps: `-1` back, `1` on.
 */
export const STEP_ATTRIBUTE = 'data-snap-step';

/**
 * How an arrow brings its neighbour into view: gliding the strip sideways only.
 */
const NEIGHBOUR_SCROLL: ScrollIntoViewOptions = {
  behavior: 'smooth',
  block: 'nearest',
  inline: 'start',
};

/**
 * What the strip remembers while it runs: the slide it last reported, and where an arrow last sent it, the slide it
 * scrolls to, or none once the strip shows it or settles elsewhere.
 */
export interface Progress {
  readonly heading: MutableRef.MutableRef<Option.Option<number>>;
  readonly reported: MutableRef.MutableRef<number>;
}

/**
 * Where a strip is scrolled to and how wide one slide of it is.
 */
interface StripBox {
  readonly clientWidth: number;
  readonly scrollLeft: number;
}

/**
 * What the carousel needs of its strip, which an `HTMLElement` is: its box, a way to scroll it, and its slides, each
 * of which it can bring into view.
 */
export interface ScrollingStrip extends StripBox {
  readonly children: {
    readonly item: (index: number) => null | {
      readonly scrollIntoView: (options: ScrollIntoViewOptions) => void;
    };
  };
  readonly scrollBy: (options: ScrollToOptions) => void;
  readonly scrollTo: (options: ScrollToOptions) => void;
}

/**
 * A fresh {@link Progress} for a strip that opens at `start`: that slide counts as reported, and no arrow has sent it
 * anywhere.
 */
const progressFrom = (start: number): Progress => {
  return {
    heading: MutableRef.make(Option.none()),
    reported: MutableRef.make(start),
  };
};

/**
 * The slide a scroll-snap strip shows: its scroll offset in whole slides, or none while it takes no width, as before
 * it is laid out.
 */
const visibleSlide = (strip: StripBox) => {
  if (strip.clientWidth <= 0) {
    return Option.none<number>();
  }

  return Option.some(Number.round(strip.scrollLeft / strip.clientWidth, 0));
};

/**
 * How many slides an arrow key moves the strip: one back for the left arrow, one on for the right, none for any other
 * key, which stays the browser's.
 */
const slideStep = (key: string) => {
  return Match.value(key).pipe(
    Match.when('ArrowLeft', () => {
      return Option.some(-1);
    }),
    Match.when('ArrowRight', () => {
      return Option.some(1);
    }),
    Match.orElse(() => {
      return Option.none<number>();
    }),
  );
};

/**
 * Scrolls the strip at once to the slide at `index`, unless it shows that slide already.
 */
const snapTo = (strip: ScrollingStrip, index: number) => {
  if (Option.contains(visibleSlide(strip), index)) {
    return;
  }

  strip.scrollTo({
    behavior: 'instant',
    left: index * strip.clientWidth,
  });
};

/**
 * Moves the strip a whole slide back or on for an arrow key, leaving every other key to the browser and an arrow key a
 * slide's content already took (such as a zoomed picture's pan) to that content.
 */
const stepByKey = (strip: ScrollingStrip, event: Pick<KeyboardEvent, 'defaultPrevented' | 'key' | 'preventDefault'>) => {
  Option.match(
    Option.filter(slideStep(event.key), () => {
      return !event.defaultPrevented;
    }),
    {
      onNone: Function.constVoid,
      onSome: (slides) => {
        event.preventDefault();
        strip.scrollBy({
          left: slides * strip.clientWidth,
        });
      },
    },
  );
};

/**
 * The slide the strip shows, when a swipe, a key, a snap or an arrow has brought another one into view, which it then
 * counts as reported, forgetting an arrow's heading once the strip shows it; none for a scroll within the same slide.
 */
const reportShown = (strip: StripBox, progress: Progress) => {
  const slide = Option.filter(visibleSlide(strip), (index) => {
    return index !== MutableRef.get(progress.reported);
  });

  Option.match(slide, {
    onNone: Function.constVoid,
    onSome: (index) => {
      MutableRef.set(progress.reported, index);
      MutableRef.update(
        progress.heading,
        Option.filter((target) => {
          return target !== index;
        }),
      );
    },
  });

  return slide;
};

/**
 * How many slides the arrow a press landed on steps the strip, or none for a press elsewhere on the carousel.
 */
const arrowStep = (target: Pick<Element, 'closest'>) => {
  return pipe(
    Option.fromNullOr(target.closest(`[${STEP_ATTRIBUTE}]`)),
    Option.flatMap((arrow) => {
      return Number.parse(arrow.getAttribute(STEP_ATTRIBUTE) ?? '');
    }),
  );
};

/**
 * Scrolls the strip `step` slides on from the slide it shows, or from the one an arrow already sent it to, so a second
 * press before it arrives goes one further, and records that it is heading there; nothing past either end.
 */
const stepByArrow = (strip: ScrollingStrip, progress: Progress, step: number) => {
  const aimed = Option.getOrElse(MutableRef.get(progress.heading), () => {
    return MutableRef.get(progress.reported);
  });

  const slide = strip.children.item(aimed + step);

  if (Predicate.isNull(slide)) {
    return;
  }

  MutableRef.set(progress.heading, Option.some(aimed + step));
  slide.scrollIntoView(NEIGHBOUR_SCROLL);
};

/**
 * Whether an event's target is an element, which an arrow press lands on.
 */
const isElement = (target: EventTarget): target is EventTarget & Pick<Element, 'closest'> => {
  return Predicate.hasProperty(target, 'closest');
};

/**
 * Follows an arrow's press in place of its link, so stepping through the slides leaves the history and the address
 * untouched.
 */
const pressArrow = (strip: ScrollingStrip, progress: Progress, event: MouseEvent) => {
  const step = pipe(Option.fromNullOr(event.target), Option.filter(isElement), Option.flatMap(arrowStep));

  Option.match(step, {
    onNone: Function.constVoid,
    onSome: (slides) => {
      event.preventDefault();
      stepByArrow(strip, progress, slides);
    },
  });
};

/**
 * The steps the carousel's listeners take, for a test that drives them on a double of the strip: opening at a slide
 * (`snapTo`), an arrow key (`slideStep`, `stepByKey`), a scroll (`visibleSlide`, `reportShown`) and an arrow press
 * (`arrowStep`, `stepByArrow`, `pressArrow`), from a fresh `progressFrom(start)`.
 */
export const SlideSteps = {
  arrowStep,
  pressArrow,
  progressFrom,
  reportShown,
  slideStep,
  snapTo,
  stepByArrow,
  stepByKey,
  visibleSlide,
};
