import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { startWorkspaceSession } from '#src/features/workspace/lib/workspace-session-start.ts';
import { installedCheckout, uninstalledCheckout, worktreeOfInstalledCheckout, writeCheckout } from '#tests/helpers/workspace-checkout.ts';

/**
 * What the hook printed, where Claude Code reads the session context.
 */
const printed = Effect.map(TestConsole.logLines, (lines) => {
  return Array.join(Array.map(lines, globalThis.String), '\n');
});

layer(NodeServices.layer, {
  buildPerTest: true,
})('Workspace session start', (it) => {
  it.effect('prints nothing for a checkout that loads its own packages', () => {
    return Effect.gen(function* () {
      const root = yield* installedCheckout;

      yield* startWorkspaceSession(root);

      const context = yield* printed;
      assert.strictEqual(context, '');
    });
  });

  it.effect("tells the agent to run npm ci in a worktree that loads the main checkout's packages", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { main, worktree } = yield* worktreeOfInstalledCheckout;
      const mainSite = yield* fileSystem.realPath(path.join(main, 'apps', 'site'));

      yield* startWorkspaceSession(worktree);

      const context = yield* printed;
      assert.include(context, `This checkout (${worktree}) does not load its own workspace packages`);
      assert.include(context, `\`@studio/site\` resolves to ${mainSite}`);
      assert.include(context, `Run \`npm ci\` in ${worktree}`);
    });
  });

  it.effect('names the first scoped package that resolves elsewhere and counts the rest', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* worktreeOfInstalledCheckout;

      yield* startWorkspaceSession(worktree);

      const context = yield* printed;
      assert.include(context, '`@studio/site` resolves to');
      assert.include(context, 'and 1 more of its packages resolve elsewhere or not at all');
      assert.notInclude(context, 'eslint-stub');
    });
  });

  it.effect('names a package that is not installed at all', () => {
    return Effect.gen(function* () {
      const root = yield* uninstalledCheckout;

      yield* startWorkspaceSession(root);

      const context = yield* printed;
      assert.include(context, '`@studio/site` is not installed');
    });
  });

  it.effect('says why when a workspace manifest has no name', () => {
    return Effect.gen(function* () {
      const root = yield* installedCheckout;
      yield* writeCheckout(root, {
        'packages/broken/package.json': {
          private: true,
        },
      });

      yield* startWorkspaceSession(root);

      const context = yield* printed;
      assert.include(context, `Could not check that the checkout ${root} loads its own workspace packages`);
      assert.include(context, 'a workspace manifest has no name');
    });
  });

  it.effect('skips folders without a manifest and a missing workspace folder', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'packages/notes/README.md': '# Notes\n',
      });

      yield* startWorkspaceSession(root);

      const context = yield* printed;
      assert.strictEqual(context, '');
    });
  });

  it.effect('says why when the workspaces cannot be listed', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        packages: 'not a folder',
      });

      yield* startWorkspaceSession(root);

      const context = yield* printed;
      assert.include(context, `Could not check that the checkout ${root} loads its own workspace packages`);
    });
  });
});
