import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { Duration, Effect, Function } from 'effect';

import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { runHarnessKit, runHarnessKitWith } from '#tests/helpers/harness-kit-run.ts';
import { hookPayload } from '#tests/helpers/hook-inputs.ts';

layer(NodeServices.layer)('Harness kit command', (it) => {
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
