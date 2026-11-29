/**
 * What the command prints, in a suite of its own: the cases of one `layer(…)` suite share a `TestConsole`, so a case
 * that reads the console lines would see what the cases before it printed. This file holds the one case that does, and
 * `claude-hooks-command.test.ts` runs the rest of the command tree.
 */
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
