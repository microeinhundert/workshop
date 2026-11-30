import { assert, layer } from '@effect/vitest';
import { Duration, Effect, Function, Option, Stdio } from 'effect';

import { harnessKitProgram } from '#src/app/cli/harness-kit-program.ts';
import { PolicySource } from '#src/features/config/lib/policy-source.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { hookPayload } from '#src/features/testing/lib/hook-payloads.ts';
import { hookStdio } from '#src/shared/lib/hook-stdio.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A Policy source whose configuration named by `--config` denies every tool call, naming the configuration, and whose
 * configuration at the repository root has no Policies.
 */
const CONFIGURED_SOURCE = PolicySource.of({
  policiesFor: (flag: Option.Option<string>) => {
    return Effect.succeed(
      HookPolicies.of({
        policies: Option.toArray(
          Option.map(flag, (configFile): Policy => {
            return {
              events: ['PreToolUse'],
              failMode: 'closed',
              id: PolicyIdSchema.make('configured'),
              run: Function.constant(
                Effect.succeed(
                  DecisionSchema.cases.Deny.make({
                    fix: 'Use another configuration.',
                    reason: `Configured by ${configFile}.`,
                  }),
                ),
              ),
              timeout: Duration.seconds(1),
            };
          }),
        ),
      }),
    );
  },
});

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

      assert.strictEqual(failure._tag, 'ShowHelp');
    });
  });
});
