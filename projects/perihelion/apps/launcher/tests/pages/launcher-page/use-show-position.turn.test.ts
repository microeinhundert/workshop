// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { mounted, moved, PAUSED, pausedAt, PLAY, playingAt, settled } from '#tests/helpers/shown-position.ts';

describe('useShowPosition, as a Show is told to play or to pause', () => {
  it.live('asks the Stage to play where it stands, with no moment, where the timeline was not moved', () => {
    return Effect.gen(function* () {
      const { asked, say, show } = yield* mounted;

      say(PAUSED);
      show().turn();

      const commands = yield* asked;

      assert.deepStrictEqual(commands, [PLAY]);
    });
  });

  it.live('asks for no moment where the hand was taken from the timeline before it let go', () => {
    return Effect.gen(function* () {
      const { asked, say, show } = yield* mounted;

      say(PAUSED);
      show().hold(10);
      show().follow();
      show().turn();

      const commands = yield* asked;

      assert.deepStrictEqual(commands, [PLAY]);
    });
  });

  it.live('asks for no moment again that the Stage was asked for', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      moved(show(), 10);
      yield* settled;
      show().turn();
      yield* answer;

      const commands = yield* asked;

      assert.deepStrictEqual(commands, [pausedAt(10), PLAY]);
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
});
