import { Array, Effect, Function, Option, Predicate, type Scope } from 'effect';

import { nameOf } from '#src/shared/lib/element-name.ts';
import { changeByFocus } from '#src/shared/lib/focused-pixels.ts';
import { awaited } from '#src/shared/lib/test-browser.ts';
import type { FocusStop, FocusWalk } from '#src/shared/model/focus-walk.ts';

/**
 * What a person works with the keyboard. A radio button is left out, since the focus stops at one of its group.
 */
const WORKABLE = 'a[href], button, input:not([type="hidden"], [type="radio"]), select, summary, textarea, [tabindex]';

/**
 * What cannot be worked, whatever it is.
 */
const OUT_OF_REACH = ':disabled, [inert], [inert] *, [tabindex^="-"], .shell-end';

/**
 * What takes everything else out of reach while it is open, and so keeps the focus.
 */
const MODAL = 'dialog:modal, [aria-modal="true"]';

/**
 * How often Tab is pressed per thing that can be worked before the focus counts
 * as caught. Some hold it for more than one press, as a field for a date does.
 */
const PRESSES_EACH = 8;

/**
 * The two ends of a walk, outside of the story: where it begins and where it has to come out.
 */
interface Ends {
  readonly before: HTMLElement;
  readonly behind: HTMLElement;
}

/**
 * An end of a walk: nothing to see, and the focus stops at it.
 */
const makeEnd = (): HTMLElement => {
  const end = document.createElement('div');

  end.setAttribute('class', 'shell-end');
  end.setAttribute('tabindex', '0');
  end.setAttribute('style', 'position: fixed; inline-size: 0; block-size: 0; outline: none;');

  return end;
};

/**
 * Puts the ends of a walk round the story, until the scope closes.
 */
const placedEnds = Effect.acquireRelease(
  Effect.sync((): Ends => {
    const before = makeEnd();
    const behind = makeEnd();

    document.body.prepend(before);
    document.body.append(behind);

    return {
      before,
      behind,
    };
  }),
  ({ before, behind }) => {
    return Effect.sync(() => {
      before.remove();
      behind.remove();
    });
  },
);

/**
 * Presses Tab, as a person does, and gives what has the focus then.
 */
const nextFocused = Effect.gen(function* () {
  const { userEvent } = yield* awaited('loaded its keyboard', () => {
    return import('vitest/browser');
  });

  yield* awaited('pressed Tab', () => {
    return userEvent.tab();
  });

  return Option.fromNullishOr(document.querySelector<HTMLElement>(':focus'));
});

/**
 * What can be worked in the story now.
 */
const workableNow = (): readonly HTMLElement[] => {
  return Array.filter(Array.fromIterable(document.querySelectorAll<HTMLElement>(WORKABLE)), (element) => {
    return (
      !element.matches(OUT_OF_REACH) &&
      element.checkVisibility({
        visibilityProperty: true,
      })
    );
  });
};

/**
 * Where the focus is on its way: the elements it has stopped at, and how often Tab may still be pressed.
 */
interface Way {
  readonly ends: Ends;
  readonly pressesLeft: number;
  readonly stops: readonly Reached[];
}

/**
 * An element the focus stopped at, with how much it changed there.
 */
interface Reached {
  readonly changedPixels: number;
  readonly element: HTMLElement;
}

/**
 * How a walk ended.
 */
interface Walked {
  readonly hasLeft: boolean;
  readonly stops: readonly Reached[];
}

/**
 * Whether the focus has come round to where it began inside something that keeps it on purpose.
 */
const isKeptRound = (element: HTMLElement, stops: readonly Reached[]): boolean => {
  return (
    Option.exists(Array.head(stops), (first) => {
      return first.element === element;
    }) && element.matches(`:is(${MODAL}) *`)
  );
};

/**
 * The stops of a way with what has the focus now, unless the focus was there before.
 */
const withStop = Effect.fnUntraced(function* ({ ends, stops }: Way, focused: Option.Option<HTMLElement>) {
  const added = Option.filter(focused, (element) => {
    return !Array.some(stops, (stop) => {
      return stop.element === element;
    });
  });

  if (Option.isNone(added)) {
    return stops;
  }

  return Array.append(stops, {
    changedPixels: yield* changeByFocus(added.value, ends.before),
    element: added.value,
  });
});

/**
 * Follows the focus from where it is until it comes out behind the story, or Tab was pressed often enough.
 */
const walkOn = Effect.fnUntraced(function* (way: Way): Effect.fn.Return<Walked> {
  const { ends, pressesLeft, stops } = way;
  const focused = yield* nextFocused;

  const hasLeft = Option.exists(focused, (element) => {
    return element === ends.behind || isKeptRound(element, stops);
  });

  if (hasLeft || pressesLeft === 0) {
    return {
      hasLeft,
      stops,
    };
  }

  return yield* walkOn({
    ends,
    pressesLeft: pressesLeft - 1,
    stops: yield* withStop(way, focused),
  });
});

/**
 * What is known of a stop, given the one before it.
 */
const stopOf = ({ changedPixels, element }: Reached, last: Option.Option<Reached>): FocusStop => {
  return {
    changedPixels,
    isBehindLast: Option.match(last, {
      onNone: Function.constTrue,
      onSome: (before) => {
        return (before.element.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) > 0;
      },
    }),
    name: nameOf(element),
    place: element.getBoundingClientRect(),
  };
};

/**
 * Takes the focus through the story as it stands now, with a real press of Tab
 * at each step, from before its first stop until it comes out behind the last.
 */
export const walkedFocus = Effect.gen(function* (): Effect.fn.Return<FocusWalk, never, Scope.Scope> {
  const ends = yield* placedEnds;
  const workable = workableNow();
  const isModal = Predicate.isNotNull(document.querySelector(MODAL));

  ends.before.focus({
    preventScroll: true,
  });

  const { hasLeft, stops } = yield* walkOn({
    ends,
    pressesLeft: (workable.length + 1) * PRESSES_EACH,
    stops: [],
  });

  const missed = Array.filter(workable, (element) => {
    return (
      !isModal &&
      !Array.some(stops, (stop) => {
        return stop.element === element;
      })
    );
  });

  return {
    hasLeft,
    missed: Array.map(missed, nameOf),
    stops: Array.map(stops, (stop, index) => {
      return stopOf(stop, Array.get(stops, index - 1));
    }),
  };
}).pipe(Effect.scoped);
