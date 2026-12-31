// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { mounted, moved, PAUSED, pausedAt, PLAY, playingAt, settled } from '#tests/helpers/shown-position.ts';

describe('useShowPosition, as a Show is told to play or to pause', () => {
  it.effect('asks the Stage to play where it stands, with no moment, where the timeline was not moved', () => {
    return Effect.gen(function* () {
      const { asked, say, show } = yield* mounted;

      say(PAUSED);
      show().turn();

      const commands = yield* asked;

      assert.deepStrictEqual(commands, [PLAY]);
    });
  });

  it.effect('asks for no moment where the hand was taken from the timeline before it let go', () => {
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

  it.effect('asks for no moment again once the Stage says the Show is there', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      moved(show(), 10);
      yield* answer;
      say({
        isThere: true,
        transport: pausedAt(10),
      });
      show().turn();

      const commands = yield* asked;

      assert.deepStrictEqual(commands, [pausedAt(10), PLAY]);
    });
  });

  it.effect('asks for no moment again once the Stage has answered and says once more where the Show is, though it is the same moment', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      moved(show(), 10);
      yield* settled;
      // The Stage tells that the Show is there before it answers the command, and tells the same again after.
      say({
        isThere: true,
        transport: pausedAt(10),
      });
      yield* answer;
      say({
        isThere: true,
        transport: pausedAt(10),
      });
      show().turn();

      const commands = yield* asked;

      assert.deepStrictEqual(commands, [pausedAt(10), PLAY]);
    });
  });

  it.effect('asks a later Opening for no moment that was picked in the Show before it', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      moved(show(), 10);
      yield* settled;
      // The Stage tells that the Show is there before it answers the command.
      say({
        isThere: true,
        transport: pausedAt(10),
      });
      yield* answer;
      // The Show is started anew, and its Opening plays: any moment would end it.
      say({
        isThere: true,
        transport: playingAt(-20),
      });
      show().turn();

      const commands = yield* asked;

      assert.deepStrictEqual(commands, [
        pausedAt(10),
        {
          isPlaying: false,
        },
      ]);
    });
  });

  it.effect('asks for the picked moment again where the Stage refused the first command for it', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      moved(show(), 10);
      yield* settled;
      show().turn();
      // The page shows the refusal only after the next command has gone.
      yield* answer;
      say({
        ...PAUSED,
        isRefused: true,
      });

      const commands = yield* asked;

      assert.deepStrictEqual(commands, [pausedAt(10), playingAt(10)]);
    });
  });

  it.effect('asks for no moment where the Show is told to play twice before the Stage answers', () => {
    return Effect.gen(function* () {
      const { answer, asked, say, show } = yield* mounted;

      say(PAUSED);
      show().turn();
      show().turn();
      yield* answer;

      const commands = yield* asked;

      assert.deepStrictEqual(commands, [PLAY, PLAY]);
    });
  });

  it.effect('keeps a moment that waits for a busy Stage, where the Show is told to play before the Stage hears of it', () => {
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
