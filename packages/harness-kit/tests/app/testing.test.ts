import { assert, layer } from '@effect/vitest';
import { DecisionSchema, type Policy, PolicyIdSchema } from '@microeinhundert/harness-kit';
import { Duration, Effect, Function, Layer } from '@microeinhundert/harness-kit/effect';
import { NodeServices } from '@microeinhundert/harness-kit/effect/platform-node';
import { inMemorySessionState, preToolUse, runHook } from '@microeinhundert/harness-kit/testing';

/**
 * A Policy, written as a configuration writes one, that denies `rm -rf`.
 */
const NO_REMOVE: Policy = {
  events: ['PreToolUse'],
  failMode: 'closed',
  id: PolicyIdSchema.make('no-remove'),
  run: Function.constant(
    Effect.succeed(
      DecisionSchema.cases.Deny.make({
        fix: 'Delete the files one by one.',
        reason: 'Removing trees is not allowed.',
      }),
    ),
  ),
  timeout: Duration.seconds(1),
};

// The kit's own Effect and fakes, from its bundled entries.
layer(Layer.merge(NodeServices.layer, inMemorySessionState([])))('Testing export', (it) => {
  it.effect('runs a hook from the bundled entry, with its payload builders and fake session state', () => {
    return Effect.gen(function* () {
      const answer = yield* runHook([NO_REMOVE], preToolUse('rm -rf build'));

      assert.deepStrictEqual(answer, {
        exitCode: 2,
        stderr: 'Removing trees is not allowed.\nFix: Delete the files one by one.',
        stdout: '',
      });
    });
  });
});
