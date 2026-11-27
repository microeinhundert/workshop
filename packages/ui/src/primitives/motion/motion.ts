import { Component, Mount } from '@effect/ui';
import { spring, type SpringPreset } from '@remix-run/ui/animation';
import { Effect, Option, Ref, Schema, Stream } from 'effect';

/**
 * How far an entering element travels into place, in pixels.
 */
const RISE_DISTANCE = 12;

/**
 * The scale a leaving element shrinks to as it fades out.
 */
const LEAVE_SCALE = 0.94;

/**
 * The media query of a person who asks to reduce motion; every motion is off under it.
 */
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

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
 * A motion playing on an element, which settles once it has played out or been cut short.
 */
interface Playing {
  readonly finished: Promise<unknown>;
}

/**
 * What the motion needs of the element it moves, which an `HTMLElement` is: a way to play keyframes, where it sits in
 * its offset parent, and the window that says whether its viewer asks to reduce motion.
 */
export interface MovingNode {
  readonly animate: (keyframes: PropertyIndexedKeyframes, options: KeyframeAnimationOptions) => Playing;
  readonly offsetLeft: number;
  readonly offsetTop: number;
  readonly ownerDocument: {
    readonly defaultView: null | {
      readonly matchMedia: (query: string) => {
        readonly matches: boolean;
      };
    };
  };
}

/**
 * One motion: its keyframes, the spring it moves on and whether its last frame holds once it ends.
 */
interface Movement {
  readonly isHeld: boolean;
  readonly keyframes: PropertyIndexedKeyframes;
  readonly preset: SpringPreset;
}

/**
 * The motion of each way to enter, on the smooth spring.
 */
const ENTERING: Readonly<Record<Exclude<Enter, 'none'>, Movement>> = {
  drop: {
    isHeld: false,
    keyframes: {
      opacity: [0, 1],
      transform: [`translateY(-${RISE_DISTANCE}px)`, 'none'],
    },
    preset: 'smooth',
  },
  fade: {
    isHeld: false,
    keyframes: {
      opacity: [0, 1],
    },
    preset: 'smooth',
  },
  rise: {
    isHeld: false,
    keyframes: {
      opacity: [0, 1],
      transform: [`translateY(${RISE_DISTANCE}px)`, 'none'],
    },
    preset: 'smooth',
  },
};

/**
 * A leaving element shrinks as it fades out, on the snappy spring, and holds its last frame until the view removes it.
 */
const LEAVING: Movement = {
  isHeld: true,
  keyframes: {
    opacity: [1, 0],
    transform: ['none', `scale(${LEAVE_SCALE})`],
  },
  preset: 'snappy',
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
    preset: 'smooth',
  };
};

/**
 * Whether the person viewing the element's document asks to reduce motion.
 */
const prefersReducedMotion = (node: MovingNode) => {
  return node.ownerDocument.defaultView?.matchMedia(REDUCED_MOTION).matches ?? false;
};

/**
 * Starts a motion on an element, unless the person asks to reduce motion; the running animation, if one started.
 */
const start = (node: MovingNode, motion: Movement) => {
  return Effect.sync(() => {
    if (prefersReducedMotion(node)) {
      return Option.none<Playing>();
    }

    const { duration, easing } = spring(motion.preset);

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
 * Plays a motion on an element and waits until it has played out; a motion cut short, by another or by the element
 * leaving, ends the wait as well. Under reduced motion it plays nothing and ends at once.
 */
const play = Effect.fn('Motion.play')(function* (node: MovingNode, motion: Movement) {
  const animation = yield* start(node, motion);

  if (Option.isNone(animation)) {
    return;
  }

  yield* Effect.tryPromise({
    catch: () => {
      return MotionCutShort.make({});
    },
    try: () => {
      return animation.value.finished;
    },
  }).pipe(Effect.ignore);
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
    yield* start(node, ENTERING[args.enter]);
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
 * A newly shown page rises into place, as `enterPage` of the Remix kit lets it; under reduced motion it is simply there.
 */
const EnterPage = Mount.make('EnterPage', {}, (node: HTMLElement) => {
  return play(node, ENTERING.rise).pipe(Effect.as(Component.noop));
});

/**
 * The Studio's motion as Effect UI mounts: {@link Animate}, an element's entrance, layout moves and exit, and
 * {@link EnterPage}, a page's entrance; `follow` and `play` are their bodies, for a test or a host that drives them.
 */
export const Motion = {
  Animate,
  EnterPage,
  follow,
  play,
};
