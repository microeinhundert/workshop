import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { runClaudeHooks, runSessionStartHook } from '#tests/helpers/claude-hooks-run.ts';
import { fakeCodeGraphRoot, recordedArguments } from '#tests/helpers/fake-codegraph.ts';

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

  describe('codegraph-session-start', () => {
    it.effect('syncs the index of the checkout the session works in', () => {
      return Effect.gen(function* () {
        const root = yield* fakeCodeGraphRoot({
          exitCode: 0,
          output: 'Synced',
        });

        yield* runSessionStartHook(['codegraph-session-start'], root);

        const recorded = yield* recordedArguments(root);
        assert.strictEqual(recorded, `sync ${root}`);
      });
    });

    it.effect('fails when its input has no working directory', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(runClaudeHooks(['codegraph-session-start'], 'npm run check'));

        assert.strictEqual(failure._tag, 'HookInputInvalid');
      });
    });
  });

  describe('workspace-session-start', () => {
    it.effect('fails when its input has no working directory', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(runClaudeHooks(['workspace-session-start'], 'npm run check'));

        assert.strictEqual(failure._tag, 'HookInputInvalid');
      });
    });
  });

  describe('worktree-session-start', () => {
    it.effect('fails when its input has no working directory', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(runClaudeHooks(['worktree-session-start'], 'npm run check'));

        assert.strictEqual(failure._tag, 'HookInputInvalid');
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
