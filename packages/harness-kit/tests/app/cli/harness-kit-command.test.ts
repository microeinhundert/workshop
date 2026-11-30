import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { hookPayload, runHarnessKit } from '#tests/helpers/harness-kit-run.ts';

layer(NodeServices.layer)('Harness kit command', (it) => {
  describe('hook', () => {
    it.effect('answers the event it is named for', () => {
      return runHarnessKit(['hook', 'PreToolUse'], hookPayload('PreToolUse'));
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
