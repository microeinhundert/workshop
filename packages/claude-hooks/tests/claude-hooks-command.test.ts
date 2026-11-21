import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { runClaudeHooks } from '#tests/helpers/claude-hooks-run.ts';

layer(NodeServices.layer)('Claude hooks command', (it) => {
  describe('verifier-bash-guard', () => {
    it.effect('lets the verifier run a check', () => {
      return runClaudeHooks(['verifier-bash-guard'], 'npm run check');
    });

    it.effect('refuses another command with the guard’s failure', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(runClaudeHooks(['verifier-bash-guard'], 'git push'));

        assert.strictEqual(failure._tag, 'CommandRefused');
      });
    });
  });

  it.effect('fails with its help when no hook is named', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runClaudeHooks([], 'npm run check'));

      assert.strictEqual(failure._tag, 'ShowHelp');
    });
  });

  it.effect('fails with its help for a hook it does not have', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runClaudeHooks(['unknown-hook'], 'npm run check'));

      assert.strictEqual(failure._tag, 'ShowHelp');
    });
  });
});
