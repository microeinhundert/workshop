// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Clock, Duration, Effect, Function, MutableRef, Option } from 'effect';
import { TestClock } from 'effect/testing';
import { createElement, useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import { showForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { EMPTY_FIELDS } from '#src/pages/launcher-page/opening-fields.ts';
import { type StartControl, type StartSenders, TELLING_WAIT, useStart } from '#src/pages/launcher-page/use-start.ts';

/**
 * What the page knows as it starts a Show: whether the command is under way, whether it was refused, and whether the
 * Stage still waits at the beginning.
 */
interface Told {
  readonly isAsked: boolean;
  readonly isBusy: boolean;
  readonly isRefused: boolean;
}

/**
 * A Stage that waits at the beginning, and has taken whatever it was sent.
 */
const WAITING: Told = {
  isAsked: true,
  isBusy: false,
  isRefused: false,
};

/**
 * A Stage that has not answered a command yet.
 */
const UNANSWERED: Told = {
  isAsked: true,
  isBusy: true,
  isRefused: false,
};

/**
 * A Stage that has refused a command.
 */
const REFUSED: Told = {
  isAsked: true,
  isBusy: false,
  isRefused: true,
};

/**
 * A Stage that has begun its Show.
 */
const BEGUN: Told = {
  isAsked: false,
  isBusy: false,
  isRefused: false,
};

/**
 * Props of {@link Starting}: what starts the Show, how long it waits, and what is told each time the page has changed.
 */
interface StartingProps {
  readonly onChange: (control: StartControl) => void;
  readonly senders: StartSenders;
  readonly wait: Effect.Effect<void>;
}

/**
 * A component that starts the Show, and shows nothing of it.
 */
const Starting = ({ onChange, senders, wait }: StartingProps): null => {
  const control = useStart(senders, wait);

  useLayoutEffect(() => {
    onChange(control);
  });

  return null;
};

/**
 * Mounts the component on the test's clock for as long as the test runs: how many starts it has sent, how the last one
 * stands, what presses the button, and what tells the page something.
 */
const mounted = Effect.gen(function* () {
  const clock = yield* Clock.Clock;
  const wait = Effect.provideService(TELLING_WAIT, Clock.Clock, clock);
  const known = MutableRef.make(WAITING);
  const sent = MutableRef.make(0);
  const latest = MutableRef.make(Option.none<StartControl>());

  const root = yield* Effect.acquireRelease(
    Effect.sync(() => {
      return createRoot(document.createElement('div'));
    }),
    (mountedRoot) => {
      return Effect.sync(() => {
        mountedRoot.unmount();
      });
    },
  );

  /**
   * Renders the component with what the page knows now.
   */
  const tell = (told: Told) => {
    const { isAsked, isBusy, isRefused } = MutableRef.setAndGet(known, told);

    flushSync(() => {
      root.render(
        createElement(Starting, {
          onChange: (control) => {
            MutableRef.set(latest, Option.some(control));
          },
          senders: {
            commands: {
              isBusy,
              isStopAsked: false,
              refusal: Option.filter(Option.some(['That didn’t work.']), Function.constant(isRefused)),
              send: () => {
                MutableRef.increment(sent);
                // As on the page, a command is under way at once, and what was said of the last one is gone.
                tell(UNANSWERED);

                return Promise.resolve();
              },
            },
            isAsked,
          },
          wait,
        }),
      );
    });
  };

  const control = Effect.suspend(() => {
    // What the end of a wait has changed is rendered now, along with what the page knows already.
    tell(MutableRef.get(known));

    return Effect.fromOption(MutableRef.get(latest));
  });

  tell(WAITING);

  return {
    press: Effect.map(control, ({ start }) => {
      flushSync(() => {
        start(showForm(EMPTY_FIELDS, true));
      });
    }),
    sent,
    standing: Effect.map(control, ({ isStarting, lateness }) => {
      if (isStarting) {
        return 'starting';
      }

      if (Option.isSome(lateness)) {
        return 'late';
      }

      return 'idle';
    }),
    tell,
  };
});

describe('useStart', () => {
  it.effect('waits ten seconds from the answer on for the Stage to tell of the Show, and then takes a start again', () => {
    return Effect.gen(function* () {
      const { press, sent, standing, tell } = yield* mounted;

      yield* press;
      yield* TestClock.adjust(Duration.minutes(1));

      const unanswered = yield* standing;

      tell(WAITING);
      yield* TestClock.adjust(Duration.millis(9999));
      yield* press;

      const waiting = yield* standing;

      assert.deepStrictEqual([unanswered, waiting], ['starting', 'starting']);
      assert.strictEqual(MutableRef.get(sent), 1);

      yield* TestClock.adjust(Duration.millis(1));

      const late = yield* standing;

      yield* press;

      const again = yield* standing;

      tell(WAITING);
      yield* TestClock.adjust(Duration.seconds(10));

      const lateAgain = yield* standing;

      assert.deepStrictEqual([late, again, lateAgain], ['late', 'starting', 'late']);
      assert.strictEqual(MutableRef.get(sent), 2);
    });
  });

  it.effect.each([
    {
      next: BEGUN,
      when: 'the Stage tells of the Show',
    },
    {
      next: REFUSED,
      when: 'the start fails',
    },
  ])('waits no longer once $when, and gives the next start its whole time', ({ next }) => {
    return Effect.gen(function* () {
      const { press, standing, tell } = yield* mounted;

      yield* press;
      tell(WAITING);
      yield* TestClock.adjust(Duration.seconds(5));
      tell(next);
      tell(WAITING);

      const after = yield* standing;

      yield* press;
      tell(WAITING);
      yield* TestClock.adjust(Duration.seconds(9));

      const again = yield* standing;

      assert.deepStrictEqual([after, again], ['idle', 'starting']);
    });
  });

  it.effect('sends the start after a refused one once as well', () => {
    return Effect.gen(function* () {
      const { press, sent, standing, tell } = yield* mounted;

      yield* press;
      tell(REFUSED);
      yield* press;
      tell(WAITING);

      const answered = yield* standing;

      yield* press;

      assert.strictEqual(answered, 'starting');
      assert.strictEqual(MutableRef.get(sent), 2);
    });
  });

  it.effect('takes back that the Stage is late once it tells of the Show after all', () => {
    return Effect.gen(function* () {
      const { press, standing, tell } = yield* mounted;

      yield* press;
      tell(WAITING);
      yield* TestClock.adjust(Duration.seconds(10));

      const late = yield* standing;

      tell(BEGUN);
      tell(WAITING);

      const after = yield* standing;

      assert.deepStrictEqual([late, after], ['late', 'idle']);
    });
  });
});
