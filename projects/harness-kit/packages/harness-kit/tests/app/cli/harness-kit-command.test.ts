import { assert, describe, layer } from '@effect/vitest';
import { Duration, Effect, Function, Option } from 'effect';

import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { hookPayload } from '#src/features/testing/lib/hook-payloads.ts';
import { runHarnessKit, runHarnessKitFrom, runHarnessKitWith } from '#tests/helpers/harness-kit-run.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A Policy source whose configuration named by `--config` denies every tool call, naming the configuration, and whose
 * configuration at the repository root has no Policies.
 */
const CONFIGURED_SOURCE = {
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
};

layer(SESSION_STATE_LAYER)('Harness kit command', (it) => {
  describe('hook', () => {
    it.effect('answers the event it is named for', () => {
      return runHarnessKit(['hook', 'PreToolUse'], hookPayload('PreToolUse'));
    });

    it.effect('refuses the call its Policies deny', () => {
      return Effect.gen(function* () {
        const pushTarget: Policy = {
          events: ['PreToolUse'],
          failMode: 'closed',
          id: PolicyIdSchema.make('push-target'),
          run: Function.constant(
            Effect.succeed(
              DecisionSchema.cases.Deny.make({
                fix: 'Push to a feature branch.',
                reason: 'Pushing to main is not allowed.',
              }),
            ),
          ),
          timeout: Duration.seconds(1),
        };

        const failure = yield* Effect.flip(runHarnessKitWith([pushTarget], ['hook', 'PreToolUse'], hookPayload('PreToolUse')));

        assert.strictEqual(failure._tag, 'HookRefused');
      });
    });

    it.effect.each([
      {
        args: ['hook', 'PreToolUse', '--config', 'plugin/harness.config.ts'],
        position: 'after the event',
      },
      {
        args: ['--config', 'plugin/harness.config.ts', 'hook', 'PreToolUse'],
        position: 'before the subcommand',
      },
    ])('runs the Policies of the configuration --config names, given $position', ({ args }) => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(runHarnessKitFrom(CONFIGURED_SOURCE, args, hookPayload('PreToolUse')));

        assert.deepStrictEqual([failure._tag, failure.message], ['HookRefused', 'Configured by plugin/harness.config.ts.\nFix: Use another configuration.']);
      });
    });

    it.effect('runs the Policies of the configuration at the repository root without --config', () => {
      return runHarnessKitFrom(CONFIGURED_SOURCE, ['hook', 'PreToolUse'], hookPayload('PreToolUse'));
    });

    it.effect('fails when the payload is for another event', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(runHarnessKit(['hook', 'PreToolUse'], hookPayload('Stop')));

        assert.strictEqual(failure._tag, 'HookInputInvalid');
      });
    });

    it.effect('fails when the payload is not JSON', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(runHarnessKit(['hook', 'PreToolUse'], Effect.succeed('not json')));

        assert.strictEqual(failure._tag, 'HookInputInvalid');
      });
    });

    it.effect('fails with its help for an event Claude Code does not have', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(runHarnessKit(['hook', 'BeforeLunch'], hookPayload('PreToolUse')));

        assert.strictEqual(failure._tag, 'ShowHelp');
      });
    });
  });

  it.effect('fails with its help when no subcommand is named', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runHarnessKit([], hookPayload('PreToolUse')));

      assert.strictEqual(failure._tag, 'ShowHelp');
    });
  });

  it.effect('fails with its help for a subcommand it does not have', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runHarnessKit(['unknown'], hookPayload('PreToolUse')));

      assert.strictEqual(failure._tag, 'ShowHelp');
    });
  });
});
