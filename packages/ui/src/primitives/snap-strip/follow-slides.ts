import { Mount } from '@effect/ui';
import { Effect, MutableRef, Option, Schema, Stream } from 'effect';

import { type Progress, type ScrollingStrip, SlideSteps } from '#src/primitives/snap-strip/slide-steps.ts';

/**
 * A stream that runs `step` on each `type` event of `target` while it is read, and gives nothing.
 */
const onEach = <Event>(target: Stream.EventListener<Event>, type: string, step: (event: Event) => void) => {
  return Stream.fromEventListener<Event>(target, type).pipe(
    Stream.runForEach((event) => {
      return Effect.sync(() => {
        step(event);
      });
    }),
    Stream.fromEffectDrain,
  );
};

/**
 * The strip a carousel element holds, its first child, which is both a {@link ScrollingStrip} and an event target.
 */
type Strip = Pick<Element, 'addEventListener' | 'removeEventListener'> & ScrollingStrip;

/**
 * Each slide brought into view on the carousel while it lives, as it moves the strip a slide for an arrow key, to a
 * neighbour for an arrow press, and forgets an arrow's heading once the strip comes to rest.
 */
const shownSlides = (node: Stream.EventListener<MouseEvent>, strip: Strip, progress: Progress) => {
  return Stream.mergeAll(
    [
      onEach<KeyboardEvent>(strip, 'keydown', (event) => {
        SlideSteps.stepByKey(strip, event);
      }),
      onEach<MouseEvent>(node, 'click', (event) => {
        SlideSteps.pressArrow(strip, progress, event);
      }),
      onEach(strip, 'scrollend', () => {
        MutableRef.set(progress.heading, Option.none());
      }),
      Stream.fromEventListener(strip, 'scroll').pipe(
        Stream.map(() => {
          return SlideSteps.reportShown(strip, progress);
        }),
        Stream.filter(Option.isSome),
        Stream.map(({ value }) => {
          return value;
        }),
      ),
    ],
    {
      concurrency: 'unbounded',
    },
  );
};

/**
 * The args of {@link FollowSlides}: the slide the strip opens at, or is sent to from outside it.
 */
export interface FollowSlidesArgs {
  readonly start: number;
}

/**
 * The body of {@link FollowSlides}, on the carousel element that holds the strip (its first child) and the arrows:
 * scrolls the strip at once to `start` now and whenever `start` changes, unless it shows that slide already, and
 * gives each slide a swipe, a key, a snap or an arrow brings into view.
 */
const follow = (node: HTMLElement, args: FollowSlidesArgs, changes: Stream.Stream<FollowSlidesArgs>) => {
  return Option.match(Option.fromNullOr(node.firstElementChild), {
    onNone: () => {
      return Stream.empty;
    },
    onSome: (strip) => {
      const starts = Stream.make(args).pipe(
        Stream.concat(changes),
        Stream.runForEach(({ start }) => {
          return Effect.sync(() => {
            SlideSteps.snapTo(strip, start);
          });
        }),
        Stream.fromEffectDrain,
      );

      return Stream.merge(starts, shownSlides(node, strip, SlideSteps.progressFrom(args.start)));
    },
  });
};

/**
 * A carousel's scroll-snap behaviour, which the carousel element takes: it opens the strip at `start`, moves it a whole
 * slide for an arrow key, scrolls it to a neighbour for an arrow press, and reports each slide brought into view, which
 * the view maps to its message (`Mount.map`).
 */
const FollowSlides = Mount.makeStream(
  'FollowSlides',
  {
    args: {
      start: Schema.Finite,
    },
  },
  (node: HTMLElement, args, changes) => {
    return follow(node, args, changes);
  },
);

/**
 * The carousel's scroll-snap behaviour as a mount ({@link FollowSlides}), and the steps its listeners take
 * ({@link SlideSteps}).
 */
export const Slides = {
  ...SlideSteps,
  FollowSlides,
};
