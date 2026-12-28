// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, MutableRef, Option } from 'effect';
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
 * Props of {@link Showing}: what the Stage says, what asks it to go somewhere, and what is told of what moves the Show
 * each time the page has changed.
 */
interface ShowingProps extends Said {
  readonly move: (move: TransportMove) => Promise<void>;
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
 * A command the Stage was sent, and what answers it.
 */
interface Asked {
  readonly answer: () => void;
  readonly transport: TransportMove;
}

/**
 * A Show that plays at a moment.
 */
const playingAt = (seconds: number): Transport => {
  return {
    isPlaying: true,
    seconds,
  };
};

/**
 * A Show that is paused at a moment.
 */
const pausedAt = (seconds: number): Transport => {
  return {
    isPlaying: false,
    seconds,
  };
};

/**
 * A paused Show at its beginning.
 */
const PAUSED: Said = {
  isThere: true,
  transport: pausedAt(0),
};

/**
 * The same Show while it plays.
 */
const PLAYING: Said = {
  isThere: true,
  transport: playingAt(1),
};

/**
 * Moves the timeline to a moment and lets go of it there.
 */
const moved = ({ hold, release }: ShowPosition, moment: number) => {
  hold(moment);
  release(moment);
};

/**
 * Lets everything that waits for no more than its turn happen.
 */
const settled = Effect.sleep(Duration.millis(20));

/**
 * Mounts the component for as long as the test runs, with a Stage that answers a command only when the test says so:
 * gives what moves the Show now, what makes the Stage say something, what it was asked so far, and what answers the
 * oldest command that waits.
 */
const mounted = Effect.gen(function* () {
  const asked = MutableRef.make<readonly Asked[]>([]);
  const answered = MutableRef.make(0);
  const latest = MutableRef.make(Option.none<ShowPosition>());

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
    answer: Effect.gen(function* () {
      const oldest = yield* Effect.fromOption(Array.get(MutableRef.get(asked), MutableRef.getAndIncrement(answered)));

      oldest.answer();
      yield* settled;
    }),
    asked: Effect.gen(function* () {
      yield* settled;

      return Array.map(MutableRef.get(asked), ({ transport }) => {
        return transport;
      });
    }),
    say: (said: Said) => {
      flushSync(() => {
        root.render(
          createElement(Showing, {
            ...said,
            move: (transport) => {
              const { promise, resolve } = Promise.withResolvers<void>();

              MutableRef.update(
                asked,
                Array.append({
                  answer: resolve,
                  transport,
                }),
              );

              return promise;
            },
            onChange: (show) => {
              MutableRef.set(latest, Option.some(show));
            },
          }),
        );
      });
    },
    show: () => {
      return Option.getOrThrow(MutableRef.get(latest));
    },
  };
});

describe('useShowPosition', () => {
  it.live('leaves a Show playing that began to play while a hand was on its timeline', () => {
    return Effect.gen(function* () {
      const { asked, say, show } = yield* mounted;

      say(PAUSED);

      const { hold, release } = show();

      hold(40);
      say(PLAYING);
      release(40);

      const commands = yield* asked;

      assert.deepStrictEqual(commands, [playingAt(40)]);
    });
  });

  it.live('asks the Stage one thing at a time, and of what waits only the last', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      moved(show(), 10);
      moved(show(), 20);
      moved(show(), 30);

      const before = yield* asked;

      yield* answer;

      const after = yield* asked;

      yield* answer;

      const last = yield* asked;

      assert.deepStrictEqual(before, [pausedAt(10)]);
      assert.deepStrictEqual(after, [pausedAt(10), pausedAt(30)]);
      assert.deepStrictEqual(last, after);
    });
  });

  it.live('plays a Show that was told to while the Stage was busy, also where its timeline is moved after that', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      moved(show(), 10);
      show().turn();
      moved(show(), 30);
      yield* answer;

      const commands = yield* asked;

      assert.deepStrictEqual(Array.last(commands), Option.some(playingAt(30)));
    });
  });

  it.live('plays a Show that was told to, also where its timeline is moved before the Stage says that it plays', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      show().turn();
      yield* answer;
      moved(show(), 30);

      const commands = yield* asked;

      assert.deepStrictEqual(Array.last(commands), Option.some(playingAt(30)));
    });
  });

  it.live('leaves a Show paused whose Stage refused to play it, where its timeline is moved after that', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      show().turn();
      yield* answer;
      say({
        ...PAUSED,
        isRefused: true,
      });
      moved(show(), 30);

      const commands = yield* asked;

      assert.deepStrictEqual(Array.last(commands), Option.some(pausedAt(30)));
    });
  });

  it.live('takes a moment that was not let go of yet with the Show as it plays, and asks for it once', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      show().hold(40);
      yield* settled;
      show().turn();
      yield* answer;
      show().release(40);

      const once = yield* asked;

      moved(show(), 50);

      const twice = yield* asked;

      assert.deepStrictEqual(once, [playingAt(40)]);
      assert.deepStrictEqual(Array.last(twice), Option.some(playingAt(50)));
    });
  });

  it.live('asks the Stage to play where it stands, with no moment, where the timeline was not moved', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      show().turn();

      const first = yield* asked;

      moved(show(), 10);
      yield* answer;
      show().turn();

      const commands = yield* asked;

      assert.deepStrictEqual(first, [
        {
          isPlaying: true,
        },
      ]);
      assert.deepStrictEqual(Array.last(commands), Option.some<TransportMove>(playingAt(10)));
      assert.lengthOf(commands, 2);
    });
  });

  it.live('asks for no moment again that the Stage was asked for, where the Show is told to play after it', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      moved(show(), 10);
      yield* settled;
      show().turn();
      yield* answer;

      const commands = yield* asked;

      assert.deepStrictEqual(commands, [
        pausedAt(10),
        {
          isPlaying: true,
        },
      ]);
    });
  });

  it.live('keeps a moment that waits for a busy Stage, where the Show is told to play before the Stage hears of it', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      moved(show(), 10);
      moved(show(), 20);
      show().turn();
      yield* answer;

      const commands = yield* asked;

      assert.deepStrictEqual(commands, [pausedAt(10), playingAt(20)]);
    });
  });

  it.live('keeps the timeline nowhere where a hand lets go of a Show that is gone', () => {
    return Effect.gen(function* () {
      const { asked, say, show } = yield* mounted;

      say(PAUSED);
      show().hold(40);
      yield* settled;

      const { release } = show();

      say({
        ...PAUSED,
        isThere: false,
      });
      release(40);

      const commands = yield* asked;

      assert.lengthOf(commands, 0);
      assert.strictEqual(show().seconds, 0);
    });
  });

  it.live('asks nothing more of a Stage that closed while something waited', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      moved(show(), 10);
      moved(show(), 20);
      say({
        isThere: false,
        transport: PAUSED.transport,
      });
      yield* answer;

      const commands = yield* asked;

      assert.lengthOf(commands, 1);
    });
  });
});
