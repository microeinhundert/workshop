import { Component, Mount } from '@effect/ui';
import { LookupTable } from '@studio/effect-kit';
import { Array, Effect, Exit, Function, Option, Ref, Schema, Stream } from 'effect';

import { Springs, type SpringTiming } from '#src/shared/ui/motion/springs.ts';

/**
 * How far an entering element travels into place, in pixels.
 */
const RISE_DISTANCE = 12;

/**
 * The scale a leaving element shrinks to as it fades out.
 */
const LEAVE_SCALE = 0.94;

/**
 * How an element enters: rising into place (`rise`), dropping into place (`drop`), fading in (`fade`), or not at all
 * (`none`), for an element that was already on the page when it was first drawn.
 */
const EnterSchema = Schema.Literals(['drop', 'fade', 'none', 'rise']);

/**
 * How an element enters, as {@link EnterSchema} reads it.
 */
export type Enter = typeof EnterSchema.Type;

/**
 * The args of {@link Animate}, as a view passes them.
 */
export interface AnimateArgs {
  readonly enter: Enter;
  readonly isLeaving: boolean;
  readonly layout: string;
}

/**
 * A motion playing on an element, which settles once it has played out or been cut short, and which `cancel` cuts
 * short at once.
 */
export interface Playing {
  readonly cancel: () => void;
  readonly finished: Promise<unknown>;
}

/**
 * What a motion needs of the element it plays on, which every `Element` is: a way to play keyframes, and the window
 * that says whether its viewer asks to reduce motion.
 */
export interface AnimatedNode {
  readonly animate: (keyframes: PropertyIndexedKeyframes, options: KeyframeAnimationOptions) => Playing;
  readonly ownerDocument: {
    readonly defaultView: null | {
      readonly matchMedia: (query: string) => {
        readonly matches: boolean;
      };
    };
  };
}

/**
 * What the motion needs of the element it moves, which an `HTMLElement` is: what it plays on (`AnimatedNode`) and
 * where it sits in its offset parent.
 */
export interface MovingNode extends AnimatedNode {
  readonly offsetLeft: number;
  readonly offsetTop: number;
}

/**
 * What a page's entrance needs of the element that holds the page, which an `HTMLElement` is: a way to find the
 * parts of the page that enter.
 */
export interface PageNode {
  readonly querySelectorAll: (selectors: string) => Iterable<AnimatedNode>;
}

/**
 * The parts of a page that enter: every child of the main landmark the page holder holds but the page's head, which
 * floats fixed over the page and swaps in place. Each part moves on its own, so the glass of the head keeps blurring
 * what lies beneath it, which an ancestor fading or moving as one would cut it off from.
 */
const ENTERING_PARTS = ':scope > main > :not(header)';

/**
 * One motion: its keyframes, the timing it moves on and whether its last frame holds once it ends.
 */
interface Movement {
  readonly isHeld: boolean;
  readonly keyframes: PropertyIndexedKeyframes;
  readonly timing: SpringTiming;
}

/**
 * The motion of each way to enter, on the smooth spring.
 */
const ENTERING = LookupTable.make({
  drop: {
    isHeld: false,
    keyframes: {
      opacity: [0, 1],
      transform: [`translateY(-${RISE_DISTANCE}px)`, 'none'],
    },
    timing: Springs.timing('smooth'),
  },
  fade: {
    isHeld: false,
    keyframes: {
      opacity: [0, 1],
    },
    timing: Springs.timing('smooth'),
  },
  rise: {
    isHeld: false,
    keyframes: {
      opacity: [0, 1],
      transform: [`translateY(${RISE_DISTANCE}px)`, 'none'],
    },
    timing: Springs.timing('smooth'),
  },
} satisfies { readonly [Key in Exclude<Enter, 'none'>]: Movement });

/**
 * A leaving element shrinks as it fades out, accelerating out on the leave timing (the CSS `--motion-leave`), which is
 * quicker than any of the springs it entered on, and holds its last frame until the view removes it.
 */
const LEAVING: Movement = {
  isHeld: true,
  keyframes: {
    opacity: [1, 0],
    transform: ['none', `scale(${LEAVE_SCALE})`],
  },
  timing: Springs.LEAVE,
};

/**
 * A motion that stopped before it played out: another replaced it, or its element left.
 */
class MotionCutShort extends Schema.TaggedError<
  MotionCutShort,
  {
    readonly brand: unique symbol;
  }
>()('MotionCutShort', {}) {}

/**
 * Where an element sits in its offset parent, scroll aside.
 */
interface Offset {
  readonly left: number;
  readonly top: number;
}

/**
 * Where an element sits now.
 */
const offsetOf = (node: MovingNode): Offset => {
  return {
    left: node.offsetLeft,
    top: node.offsetTop,
  };
};

/**
 * The motion that carries an element from where it sat to where it sits now, on the smooth spring, its size aside.
 */
const moving = (from: Offset, to: Offset): Movement => {
  return {
    isHeld: false,
    keyframes: {
      transform: [`translate(${from.left - to.left}px, ${from.top - to.top}px)`, 'none'],
    },
    timing: Springs.timing('smooth'),
  };
};

/**
 * Whether the person viewing the element's document asks to reduce motion.
 */
const prefersReducedMotion = (node: AnimatedNode) => {
  return node.ownerDocument.defaultView?.matchMedia(Springs.REDUCED_MOTION).matches ?? false;
};

/**
 * Starts a motion on an element, unless the person asks to reduce motion; the running animation, if one started.
 */
const start = (node: AnimatedNode, motion: Movement) => {
  return Effect.sync(() => {
    if (prefersReducedMotion(node)) {
      return Option.none<Playing>();
    }

    const { duration, easing } = motion.timing;

    return Option.some(
      node.animate(motion.keyframes, {
        duration,
        easing,
        fill: motion.isHeld ? 'forwards' : 'auto',
      }),
    );
  });
};

/**
 * Waits until a started motion has played out; a motion cut short, by another or by the element leaving, ends the
 * wait as well, and a motion that never started, as under reduced motion, ends it at once.
 */
const playedOut = (animation: Option.Option<Playing>) => {
  return Option.match(animation, {
    onNone: Function.constant(Effect.void),
    onSome: (started) => {
      return Effect.tryPromise({
        catch: () => {
          return MotionCutShort.make({});
        },
        try: () => {
          return started.finished;
        },
      }).pipe(Effect.ignore);
    },
  });
};

/**
 * Cancels every started motion once the wait for them was interrupted, so a motion lasts no longer than the scope
 * that waits for it; a wait that ended otherwise leaves them be.
 */
const cancelInterrupted = (animations: readonly Option.Option<Playing>[], exit: Exit.Exit<void>) => {
  return Effect.sync(() => {
    if (!Exit.hasInterrupts(exit)) {
      return;
    }

    Array.forEach(Array.getSomes(animations), (animation) => {
      animation.cancel();
    });
  });
};

/**
 * Starts motions (`starting`) and waits until they have all played out (`playedOut`). Starting cannot be
 * interrupted, and an interruption from then on cancels every motion started (`cancelInterrupted`), so none outlives
 * the wait, even when the interruption lands before the wait begins.
 */
const playAll = (starting: Effect.Effect<readonly Option.Option<Playing>[]>) => {
  return Effect.acquireUseRelease(
    starting,
    (animations) => {
      return Effect.forEach(animations, playedOut, {
        concurrency: 'unbounded',
        discard: true,
      });
    },
    cancelInterrupted,
  );
};

/**
 * Plays a motion on an element and waits until it has played out (`playAll`). Under reduced motion it plays nothing
 * and ends at once.
 */
const play = Effect.fn('Motion.play')(function* (node: AnimatedNode, motion: Movement) {
  yield* playAll(start(node, motion).pipe(Effect.map(Array.of)));
});

/**
 * Lets the parts of the page an element holds (`ENTERING_PARTS`) rise into place together and waits until they have
 * played out (`playAll`): each part fades in and lifts by `RISE_DISTANCE` pixels on the smooth spring, all started in
 * one go. Under reduced motion they are simply there.
 */
const enterPage = Effect.fn('Motion.enterPage')(function* (page: PageNode) {
  yield* playAll(
    Effect.forEach(
      page.querySelectorAll(ENTERING_PARTS),
      (part) => {
        return start(part, LookupTable.get(ENTERING, 'rise'));
      },
      {
        concurrency: 1,
      },
    ),
  );
});

/**
 * Moves an element from where it last sat to where it sits now, if that differs, without waiting for the move, and
 * keeps where it sits now.
 */
const moveFrom = Effect.fn('Motion.moveFrom')(function* (node: MovingNode, last: Ref.Ref<Offset>) {
  const from = yield* Ref.get(last);
  const to = offsetOf(node);

  yield* Ref.set(last, to);

  if (from.left !== to.left || from.top !== to.top) {
    yield* start(node, moving(from, to));
  }
});

/**
 * The body of {@link Animate}: plays the element's entrance without waiting for it, moves the element from where it
 * sat each time `layout` changes, and once `isLeaving` turns true, plays its exit and ends when that has played out.
 */
const follow = Effect.fn('Motion.follow')(function* (node: MovingNode, args: AnimateArgs, changes: Stream.Stream<AnimateArgs>) {
  if (args.enter !== 'none') {
    yield* start(node, LookupTable.get(ENTERING, args.enter));
  }

  const last = yield* Ref.make(offsetOf(node));
  const hasLeft = yield* Ref.make(false);

  yield* changes.pipe(
    Stream.takeUntil(({ isLeaving }) => {
      return isLeaving;
    }),
    Stream.runForEach(({ isLeaving }) => {
      if (isLeaving) {
        return Ref.set(hasLeft, true);
      }

      return moveFrom(node, last);
    }),
  );

  if (yield* Ref.get(hasLeft)) {
    yield* play(node, LEAVING);
  }
});

/**
 * The Studio's motion on an element, on Web Animations springs and off under reduced motion: it enters as `enter`
 * says, moves from where it sat whenever `layout` changes (the caller passes what places it, such as its index), and
 * shrinks out once `isLeaving` turns true. Its result arrives once the exit has played out, at once under reduced
 * motion; the view maps it to the message that removes the element (`Mount.map`). An element takes one mount, so the
 * three motions share this one.
 */
const Animate = Mount.make(
  'Animate',
  {
    args: {
      enter: EnterSchema,
      isLeaving: Schema.Boolean,
      layout: Schema.String,
    },
  },
  (node: HTMLElement, args, changes) => {
    return follow(node, args, changes);
  },
);

/**
 * A newly shown page rises into place (`enterPage`) on the element that holds it, once that element is committed, so
 * the entrance never holds the page back; under reduced motion it is simply there.
 */
const EnterPage = Mount.make('EnterPage', {}, (node: HTMLElement) => {
  return enterPage(node).pipe(Effect.as(Component.noop));
});

/**
 * The Studio's motion as Effect UI mounts: {@link Animate}, an element's entrance, layout moves and exit, and
 * {@link EnterPage}, a page's entrance; `follow`, `enterPage` and `play` are their bodies, for a test or a host that
 * drives them.
 */
export const Motion = {
  Animate,
  EnterPage,
  enterPage,
  follow,
  play,
};
