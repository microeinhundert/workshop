import { assert, layer } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { checkoutAt, inMemorySessionState } from '#src/features/testing/api/in-memory-session-state.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';

/**
 * A call of the stand-in session.
 */
const CALL = preToolUse('git status');

/**
 * A call of another session.
 */
const OTHER_CALL = {
  ...CALL,
  sessionId: SessionIdSchema.make('session-2'),
};

layer(inMemorySessionState([checkoutAt('/work', 'main'), checkoutAt('/work/nested', 'feature/login')]), {
  buildPerTest: true,
})('In-memory session state', (it) => {
  it.effect('keeps what a session writes, apart from every other session, until it is removed', () => {
    return Effect.gen(function* () {
      const sessionState = yield* SessionState;

      yield* sessionState.write(CALL, 'stop/review', 'abc');
      const read = yield* sessionState.read(CALL, 'stop/review');
      const other = yield* sessionState.read(OTHER_CALL, 'stop/review');
      yield* sessionState.remove(CALL, 'stop/review');
      const removed = yield* sessionState.read(CALL, 'stop/review');

      assert.deepStrictEqual([read, other, removed], [Option.some('abc'), Option.none(), Option.none()]);
    });
  });

  it.effect('lists the entries of a folder of the session', () => {
    return Effect.gen(function* () {
      const sessionState = yield* SessionState;

      yield* sessionState.write(CALL, 'touches/first', 'one');
      yield* sessionState.write(CALL, 'touches/second', 'two');
      yield* sessionState.write(CALL, 'stop/review', 'abc');

      const touches = yield* sessionState.list(CALL, 'touches');
      const folder = yield* sessionState.folder(CALL);

      assert.sameMembers([...touches], ['one', 'two']);
      assert.strictEqual(folder, '/memory/harness-kit/session-1');
    });
  });

  it.effect('finds the innermost of its working copies that holds a folder, and none outside them', () => {
    return Effect.gen(function* () {
      const sessionState = yield* SessionState;

      const nested = yield* sessionState.checkout('/work/nested/src');
      const outer = yield* sessionState.checkout('/work/src');
      const outside = yield* sessionState.checkout('/workspace');

      assert.deepStrictEqual(
        [
          Option.map(nested, (checkout) => {
            return checkout.branch;
          }),
          Option.map(outer, (checkout) => {
            return checkout.branch;
          }),
          outside,
        ],
        [Option.some(Option.some('feature/login')), Option.some(Option.some('main')), Option.none()],
      );
    });
  });

  it.effect('fingerprints a text with SHA-256', () => {
    return Effect.gen(function* () {
      const sessionState = yield* SessionState;

      const fingerprint = yield* sessionState.fingerprint('abc');

      assert.strictEqual(fingerprint, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    });
  });
});
