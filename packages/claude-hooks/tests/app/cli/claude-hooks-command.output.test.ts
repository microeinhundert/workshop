/**
 * What the command prints, in a suite of its own: it builds the layer per test (`buildPerTest`) so that every case
 * starts with an empty `TestConsole` and reads only the lines it printed itself. This file holds the cases that read
 * the console, and `claude-hooks-command.test.ts` runs the rest of the command tree.
 */
import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';
import { TestConsole } from 'effect/testing';

import { runClaudeHooks, runSessionStartHook } from '#tests/helpers/claude-hooks-run.ts';
import { worktreeOfInstalledCheckout } from '#tests/helpers/workspace-checkout.ts';

layer(NodeServices.layer, {
  buildPerTest: true,
})('Claude hooks command output', (it) => {
  it.effect('prints a refusal once to standard error, where Claude Code shows it to the agent', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runClaudeHooks(['verifier-bash-guard'], 'git push'));

      const errors = yield* TestConsole.errorLines;

      assert.lengthOf(errors, 1);
      assert.include(globalThis.String(errors), failure.message);
    });
  });

  it.effect('prints the worktree warning to standard output, where Claude Code reads the session context', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* worktreeOfInstalledCheckout;

      yield* runSessionStartHook(['workspace-session-start'], worktree);

      const lines = yield* TestConsole.logLines;

      assert.lengthOf(lines, 1);
      assert.include(globalThis.String(lines), `Run \`npm ci\` in ${worktree}`);
    });
  });
});
