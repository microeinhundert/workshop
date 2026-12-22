import { assert, layer } from '@effect/vitest';
import { Array, Effect, Stdio } from 'effect';

import { harnessKitProgram } from '#src/app/cli/harness-kit-program.ts';
import { PolicySource } from '#src/features/config/lib/policy-source.ts';
import { hookPayload } from '#src/features/testing/lib/hook-payloads.ts';
import { hookStdio } from '#src/shared/lib/hook-stdio.ts';
import { CONFIGURED_SOURCE } from '#tests/helpers/harness-kit-program.ts';
import { refusalsOf } from '#tests/helpers/refused-command-lines.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Runs the program on the given arguments with a `PreToolUse` payload on its standard input.
 */
const runProgram = Effect.fn('runProgram')(function* (args: readonly string[]) {
  const payload = yield* hookPayload('PreToolUse');

  return yield* harnessKitProgram.pipe(
    Effect.provideService(
      Stdio.Stdio,
      Stdio.make({
        ...hookStdio(payload),
        args: Effect.succeed(args),
      }),
    ),
    Effect.provideService(PolicySource, CONFIGURED_SOURCE),
  );
});

layer(SESSION_STATE_LAYER)('Harness kit program', (it) => {
  it.effect('answers a hook call with the Policies of the configuration --config names', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runProgram(['hook', 'PreToolUse', '--config', 'plugin/harness.config.ts']));

      assert.deepStrictEqual([failure._tag, failure.message], ['HookRefused', 'Configured by plugin/harness.config.ts.\nFix: Use another configuration.']);
    });
  });

  it.effect('answers a hook call with the configuration at the repository root without --config', () => {
    return runProgram(['hook', 'PreToolUse']);
  });

  it.effect('leaves every other command line to the command line, which shows its help for an unknown event', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runProgram(['hook', 'BeforeLunch']));

      assert.match(Array.join(refusalsOf(failure), '\n'), /^Invalid value for argument <event>: "BeforeLunch"\./u);
    });
  });
});
