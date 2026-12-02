import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect } from 'effect';
import { TestConsole } from 'effect/testing';

import { inGateStore, onlyRunFile } from '#tests/helpers/gate-runs.ts';
import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * What the command line printed to standard error when it failed with the given arguments, and the tag of its failure.
 */
const refusal = Effect.fn('refusal')(function* (args: readonly string[]) {
  const store = yield* temporaryDirectory({});
  const failure = yield* runHarnessKit(args, Effect.succeed('')).pipe(inGateStore(store), Effect.flip);
  const errors = yield* TestConsole.errorLines;

  return {
    errors: Array.join(Array.map(errors, String), '\n'),
    tag: failure._tag,
  };
});

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Gate command', (it) => {
  it.effect('gate run runs the command after -- in the working folder and records it', () => {
    return Effect.gen(function* () {
      const store = yield* temporaryDirectory({});

      yield* runHarnessKit(['gate', 'run', 'echo', '--', 'echo', 'checked'], Effect.succeed('')).pipe(inGateStore(store));

      const log = yield* onlyRunFile(store, 'echo', '.log');
      const record = yield* onlyRunFile(store, 'echo', '.exit');

      assert.strictEqual(log, 'checked\n');
      assert.strictEqual(record, 'exited 0\n');
    });
  });

  it.effect('a name with a space is refused', () => {
    return Effect.gen(function* () {
      const refused = yield* refusal(['gate', 'run', 'my test', '--', 'true']);

      assert.strictEqual(refused.tag, 'GateRunInvalid');
      assert.include(refused.errors, 'may hold only letters');
    });
  });

  it.effect('a time limit that is not a whole number of seconds is refused', () => {
    return Effect.gen(function* () {
      const soon = yield* refusal(['gate', 'run', '--timeout', 'soon', 'test', '--', 'true']);
      const padded = yield* refusal(['gate', 'run', '--timeout', '08', 'test', '--', 'true']);

      assert.strictEqual(soon.tag, 'GateRunInvalid');
      assert.strictEqual(padded.tag, 'GateRunInvalid');
    });
  });

  it.effect('a run without a command is refused', () => {
    return Effect.gen(function* () {
      const refused = yield* refusal(['gate', 'run', 'test']);

      assert.strictEqual(refused.tag, 'GateRunInvalid');
      assert.include(refused.errors, 'give the command to run');
    });
  });

  it.effect('an await of an unknown record is refused with no run started', () => {
    return Effect.gen(function* () {
      const refused = yield* refusal(['gate', 'await', 'test.1.2']);

      assert.strictEqual(refused.tag, 'CommandExited');
      assert.include(refused.errors, 'no run started as test.1.2');
    });
  });
});
