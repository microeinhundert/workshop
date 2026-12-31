import { Array, Effect, MutableRef, Option } from 'effect';
import { createElement, useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import type { Transport, TransportMove } from '#src/features/playback/model/stage-control.ts';
import { type ShowPosition, useShowPosition } from '#src/pages/launcher-page/use-show-position.ts';

/**
 * What the Stage says of its Show at one time.
 */
interface Said {
  readonly isRefused?: boolean;
  readonly isThere: boolean;
  readonly transport: Transport;
}

/**
 * Props of {@link Showing}: what the Stage says, what asks it to go somewhere,
 * and what is told of what moves the Show each time the page has changed.
 */
interface ShowingProps extends Said {
  readonly move: (move: TransportMove, isThere: () => boolean) => Promise<void>;
  readonly onChange: (show: ShowPosition) => void;
}

/**
 * A component that follows a Show, and shows nothing of it.
 */
const Showing = ({ isRefused = false, isThere, move, onChange, transport }: ShowingProps): null => {
  const show = useShowPosition(transport, {
    isRefused,
    isThere,
    move,
  });

  useLayoutEffect(() => {
    onChange(show);
  });

  return null;
};

/**
 * A command the Stage was sent, what answers it, and what tells whether there is still a Show for it.
 */
interface Asked {
  readonly answer: () => void;
  readonly isThere: () => boolean;
  readonly transport: TransportMove;
}

/**
 * A Show that plays at a moment.
 */
export const playingAt = (seconds: number): Transport => {
  return {
    isPlaying: true,
    seconds,
  };
};

/**
 * A Show that is paused at a moment.
 */
export const pausedAt = (seconds: number): Transport => {
  return {
    isPlaying: false,
    seconds,
  };
};

/**
 * What asks a Stage to play its Show where it stands.
 */
export const PLAY: TransportMove = {
  isPlaying: true,
};

/**
 * A paused Show at its beginning.
 */
export const PAUSED: Said = {
  isThere: true,
  transport: pausedAt(0),
};

/**
 * The same Show while it plays.
 */
export const PLAYING: Said = {
  isThere: true,
  transport: playingAt(1),
};

/**
 * Moves the timeline to a moment and lets go of it there.
 */
export const moved = ({ hold, release }: ShowPosition, moment: number) => {
  hold(moment);
  release(moment);
};

/**
 * How many turns of the scheduler a test lets pass before it looks: far more than an answer takes to
 * bring the next move, though a number of turns is no proof that nothing more was to come.
 */
const SETTLING_TURNS = 16;

/**
 * Lets everything that waits for no more than its turn happen, and what comes of that, a few times over.
 */
export const settled = Effect.repeat(Effect.yieldNow, {
  times: SETTLING_TURNS,
});

/**
 * A page that goes with the scope it was mounted in.
 */
const mountedRoot = Effect.acquireRelease(
  Effect.sync(() => {
    return createRoot(document.createElement('div'));
  }),
  (root) => {
    return Effect.sync(() => {
      root.unmount();
    });
  },
);

/**
 * Notes a command the Stage is asked, and answers it only when the test says so.
 */
const noting = (asked: MutableRef.MutableRef<readonly Asked[]>) => {
  return (transport: TransportMove, isThere: () => boolean): Promise<void> => {
    const { promise, resolve } = Promise.withResolvers<void>();

    MutableRef.update(
      asked,
      Array.append({
        answer: resolve,
        isThere,
        transport,
      }),
    );

    return promise;
  };
};

/**
 * Tells whether there is still a Show for the last command.
 */
const isLastWanted = (asked: MutableRef.MutableRef<readonly Asked[]>) => {
  return () => {
    return Option.exists(Array.last(MutableRef.get(asked)), ({ isThere }) => {
      return isThere();
    });
  };
};

/**
 * The props the component has as the Stage says something: with
 * what notes the commands, and the Show's latest position.
 */
const propsOf = (said: Said, asked: MutableRef.MutableRef<readonly Asked[]>, latest: MutableRef.MutableRef<Option.Option<ShowPosition>>): ShowingProps => {
  return {
    ...said,
    move: noting(asked),
    onChange: (show) => {
      MutableRef.set(latest, Option.some(show));
    },
  };
};

/**
 * Mounts the component for as long as the test runs, with a Stage that answers a command
 * only when the test says so: gives what moves the Show now, what makes the Stage say
 * something, what it was asked so far and whether there is still a Show for the last of
 * that, and what answers the oldest command that waits.
 */
export const mounted = Effect.gen(function* () {
  const asked = MutableRef.make<readonly Asked[]>([]);
  const answered = MutableRef.make(0);
  const latest = MutableRef.make(Option.none<ShowPosition>());
  const root = yield* mountedRoot;

  return {
    answer: Effect.gen(function* () {
      const oldest = yield* Effect.fromOption(Array.get(MutableRef.get(asked), MutableRef.getAndIncrement(answered)));

      oldest.answer();
      yield* settled;
    }),
    asked: Effect.andThen(
      settled,
      Effect.sync(() => {
        return Array.map(MutableRef.get(asked), ({ transport }) => {
          return transport;
        });
      }),
    ),
    isLastWanted: isLastWanted(asked),
    say: (said: Said) => {
      flushSync(() => {
        root.render(createElement(Showing, propsOf(said, asked, latest)));
      });
    },
    show: () => {
      return Option.getOrThrow(MutableRef.get(latest));
    },
  };
});
