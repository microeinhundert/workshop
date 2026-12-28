// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Effect, Function, MutableRef, Option, Struct } from 'effect';
import { createElement, useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { type ShowMover, useHeldMoment } from '#src/pages/launcher-page/use-held-moment.ts';

/**
 * Where the Stage says the Show is, all through a test.
 */
const PLAYING: Transport = {
  isPlaying: true,
  seconds: 3,
};

/**
 * A Show that can be moved.
 */
const MOVABLE: ShowMover = {
  isRefused: false,
  isThere: true,
  move: () => {
    return Promise.resolve();
  },
};

/**
 * Props of {@link Holding}: what moves the Show, and what is told each time the page has changed: the moment the
 * timeline is kept at, none where it follows the Show, and what keeps it at another.
 */
interface HoldingProps {
  readonly mover: ShowMover;
  readonly onChange: (seconds: Option.Option<number>, hold: (seconds: number) => void) => void;
}

/**
 * A component that keeps a timeline at a moment, and shows nothing of it.
 */
const Holding = ({ mover, onChange }: HoldingProps): null => {
  const { held, hold } = useHeldMoment(PLAYING, mover);

  useLayoutEffect(() => {
    onChange(Option.map(held, Struct.get('seconds')), hold);
  });

  return null;
};

/**
 * Mounts the component for as long as the test runs: the moments it kept the timeline at, each time the page has
 * changed, what holds the timeline, and what renders it for a Show.
 */
const mounted = Effect.gen(function* () {
  const held = MutableRef.make<readonly Option.Option<number>[]>([]);
  const latestHold = MutableRef.make<(seconds: number) => void>(Function.constVoid);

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

  return {
    held,
    hold: (seconds: number) => {
      flushSync(() => {
        MutableRef.get(latestHold)(seconds);
      });
    },
    render: (mover: ShowMover) => {
      flushSync(() => {
        root.render(
          createElement(Holding, {
            mover,
            onChange: (seconds, hold) => {
              MutableRef.set(latestHold, hold);

              MutableRef.update(held, (before) => {
                return [...before, seconds];
              });
            },
          }),
        );
      });
    },
  };
});

describe('useHeldMoment', () => {
  it.effect.each([
    {
      change: {
        isRefused: true,
        isThere: true,
      },
      when: 'the Stage refuses the command',
    },
    {
      change: {
        isRefused: false,
        isThere: false,
      },
      when: 'the Show is gone',
    },
  ])('follows the Show again at once when $when, and can be held anew after that', ({ change }) => {
    return Effect.gen(function* () {
      const { held, hold, render } = yield* mounted;
      const changed = Struct.assign(MOVABLE, change);

      render(MOVABLE);
      hold(40);
      render(changed);
      hold(50);
      render(changed);

      assert.deepStrictEqual(MutableRef.get(held), [Option.none(), Option.some(40), Option.none(), Option.some(50), Option.some(50)]);
    });
  });
});
