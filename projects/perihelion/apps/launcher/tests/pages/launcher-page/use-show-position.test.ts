// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { mounted, moved, PAUSED, pausedAt, PLAYING, playingAt, settled } from '#tests/helpers/shown-position.ts';

describe('useShowPosition', () => {
  it.effect('leaves a Show playing that began to play while a hand was on its timeline', () => {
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

  it.effect('asks the Stage one thing at a time, and of what waits only the last', () => {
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

  it.effect('plays a Show that was told to while the Stage was busy, also where its timeline is moved after that', () => {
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

  it.effect('plays a Show that was told to, also where its timeline is moved before the Stage says that it plays', () => {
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

  it.effect('leaves a Show paused whose Stage refused to play it, where its timeline is moved after that', () => {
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

  it.effect('takes a moment that was not let go of yet with the Show as it plays, and asks for it once', () => {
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

  it.effect('keeps the timeline nowhere where a hand lets go of a Show that is gone', () => {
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

  it.effect('asks nothing more of a Stage that closed while something waited', () => {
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

  it.effect('tells of a move that still waits for its turn that its Show has gone', () => {
    return Effect.gen(function* () {
      const { isLastWanted, say, show } = yield* mounted;

      say(PLAYING);
      moved(show(), 10);

      const before = isLastWanted();

      say({
        ...PLAYING,
        isThere: false,
      });

      assert.deepStrictEqual([before, isLastWanted()], [true, false]);
    });
  });
});
