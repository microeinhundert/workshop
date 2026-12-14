import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';
import { worktreeCheckPending } from '#src/features/session/lib/worktree-check-pending.ts';
import { sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { WORKSPACE_LINKS_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-links-constructor.ts';
import { WORKTREE_HEALTH_CONSTRUCTOR } from '#src/features/worktree/lib/worktree-health-constructor.ts';
import { repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
import { bashIn } from '#tests/helpers/protected-project.ts';
import { sessionStartContext, toolCallContext } from '#tests/helpers/session-start.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { worktreeOfInstalledCheckout } from '#tests/helpers/workspace-checkout.ts';

/**
 * A free-space limit no disk has less than, so the disk check passes.
 */
const NO_LIMIT = {
  lowDisk: '1 B',
};

/**
 * A free-space limit no disk reaches, so the disk check reports.
 */
const ALWAYS_LOW = {
  lowDisk: '1 EiB',
};

/**
 * The options that read only the `@acme/*` packages of the stand-in workspace.
 */
const ACME = {
  scope: '@acme/',
};

/**
 * The stand-in workspace's worktree that loads the main checkout's packages, with a git dir of its own inside the main
 * checkout's, as `git worktree add` lays it out.
 */
const linkedWorkspaceWorktree = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { main, worktree } = yield* worktreeOfInstalledCheckout;
  const gitDir = path.join(main, '.git', 'worktrees', 'agent');

  yield* fileSystem.makeDirectory(gitDir, {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(gitDir, 'commondir'), '../..\n');
  yield* fileSystem.writeFileString(path.join(worktree, '.git'), `gitdir: ${gitDir}\n`);

  return worktree;
});

layer(SESSION_STATE_LAYER)('the session-start checks at a worktree agent’s first tool call', (it) => {
  it.effect('run on the Bash and editing calls a worktree agent makes, beside the session start', () => {
    return Effect.gen(function* () {
      const health = yield* Effect.fromResult(WORKTREE_HEALTH_CONSTRUCTOR.requireRule({}));
      const links = yield* Effect.fromResult(WORKSPACE_LINKS_CONSTRUCTOR.requireRule({}));

      assert.deepStrictEqual(
        [health.events, health.tools, links.events, links.tools],
        [
          ['SessionStart', 'PreToolUse'],
          ['Bash', ...EDITING_TOOLS],
          ['SessionStart', 'PreToolUse'],
          ['Bash', ...EDITING_TOOLS],
        ],
      );
    });
  });

  it.effect('tell a worktree agent about a stale base at its first tool call, and only then', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(true);

      const first = yield* toolCallContext(WORKTREE_HEALTH_CONSTRUCTOR, worktree, NO_LIMIT);
      const second = yield* toolCallContext(WORKTREE_HEALTH_CONSTRUCTOR, worktree, NO_LIMIT);

      assert.include(first, `This worktree (${worktree}) is at`);
      assert.strictEqual(second, '');
    });
  });

  it.effect('tell a worktree agent that it loads the main checkout’s packages at its first tool call', () => {
    return Effect.gen(function* () {
      const worktree = yield* linkedWorkspaceWorktree;

      const first = yield* toolCallContext(WORKSPACE_LINKS_CONSTRUCTOR, worktree, ACME);
      const second = yield* toolCallContext(WORKSPACE_LINKS_CONSTRUCTOR, worktree, ACME);

      assert.include(first, `This checkout (${worktree}) does not load its own workspace packages`);
      assert.strictEqual(second, '');
    });
  });

  it.effect('add nothing to a tool call from the main checkout, which its session start checked', () => {
    return Effect.gen(function* () {
      const { main } = yield* repositoryWithWorktree(false);

      const context = yield* toolCallContext(WORKTREE_HEALTH_CONSTRUCTOR, main, ALWAYS_LOW);

      assert.strictEqual(context, '');
    });
  });

  it.effect('add nothing to a tool call from a folder that is no git checkout', () => {
    return Effect.gen(function* () {
      const { main } = yield* repositoryWithWorktree(false);
      const path = yield* Path.Path;

      const context = yield* toolCallContext(WORKTREE_HEALTH_CONSTRUCTOR, path.dirname(main), ALWAYS_LOW);

      assert.strictEqual(context, '');
    });
  });

  it.effect('add nothing to the first tool call in a worktree a session start already checked', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(true);

      const start = yield* sessionStartContext(WORKTREE_HEALTH_CONSTRUCTOR, worktree, NO_LIMIT);
      const call = yield* toolCallContext(WORKTREE_HEALTH_CONSTRUCTOR, worktree, NO_LIMIT);

      assert.include(start, `This worktree (${worktree}) is at`);
      assert.strictEqual(call, '');
    });
  });

  it.effect('keep the mark of each Policy apart, so one check’s run does not skip another’s', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* repositoryWithWorktree(true);

      yield* toolCallContext(WORKSPACE_LINKS_CONSTRUCTOR, worktree, ACME);
      const health = yield* toolCallContext(WORKTREE_HEALTH_CONSTRUCTOR, worktree, NO_LIMIT);

      assert.include(health, `This worktree (${worktree}) is at`);
    });
  });

  it.effect('admit a session start and the first tool call of a worktree, and turn away the rest before the rule loads', () => {
    return Effect.gen(function* () {
      const { main, worktree } = yield* repositoryWithWorktree(true);
      const pending = worktreeCheckPending(PolicyIdSchema.make('worktree-health'));

      const before = yield* pending(bashIn(worktree, 'ls'));
      const start = yield* pending(sessionStartIn(main));
      const mainCall = yield* pending(bashIn(main, 'ls'));
      yield* toolCallContext(WORKTREE_HEALTH_CONSTRUCTOR, worktree, NO_LIMIT);
      const after = yield* pending(bashIn(worktree, 'ls'));

      assert.deepStrictEqual([before, start, mainCall, after], [true, true, false, false]);
    });
  });

  it.effect('let every call through without a check where the mark cannot be written, rather than check each call', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { main, worktree } = yield* repositoryWithWorktree(true);
      yield* fileSystem.writeFileString(path.join(main, '.git', 'worktrees', 'agent', 'harness-kit'), '');

      const context = yield* toolCallContext(WORKTREE_HEALTH_CONSTRUCTOR, worktree, NO_LIMIT);

      assert.strictEqual(context, '');
    });
  });
});
