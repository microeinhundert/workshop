import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';
import { TestConsole } from 'effect/testing';

import { runClaudeHooks } from '#tests/helpers/claude-hooks-run.ts';

layer(NodeServices.layer)('Claude hooks command output', (it) => {
  it.effect('prints a refusal once to standard error, where Claude Code shows it to the agent', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runClaudeHooks(['verifier-bash-guard'], 'git push'));

      const errors = yield* TestConsole.errorLines;

      assert.lengthOf(errors, 1);
      assert.include(globalThis.String(errors), failure.message);
    });
  });
});
