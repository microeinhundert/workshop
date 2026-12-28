import { assert, layer } from '@effect/vitest';
import { dyingFileSystem, failingFileSystem, hangingFileSystem, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, FileSystem, Option, Path } from 'effect';
import { TestClock } from 'effect/testing';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { WORKSPACE_LINKS_CONSTRUCTOR } from '#src/features/workspace/lib/workspace-links-constructor.ts';
import type { WorkspaceLinksOptionsSchema } from '#src/features/workspace/model/workspace-links-options.ts';
import { linkIntoPnpmStore, managerCheckout, writeManagerCheckout } from '#tests/helpers/package-manager-checkouts.ts';
import { sessionStartContext } from '#tests/helpers/session-start.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { installedCheckout, uninstalledCheckout, worktreeOfInstalledCheckout, writeCheckout } from '#tests/helpers/workspace-checkout.ts';

/**
 * The options of the Policy as a configuration writes them.
 */
type WrittenOptions = typeof WorkspaceLinksOptionsSchema.Encoded;

/**
 * The options that read only the `@acme/*` packages, as a repository with a package outside its scope sets them.
 */
const ACME: WrittenOptions = {
  scope: '@acme/',
};

/**
 * The options that read the `@acme/*` packages of `packages/`, named by a glob rather than read from the root manifest.
 */
const PACKAGES: WrittenOptions = {
  manifests: 'packages/*/package.json',
  scope: '@acme/',
};

/**
 * Runs the Policy at a session start in the given folder, and returns the context it adds.
 */
const startIn = (cwd: string, options: WrittenOptions = ACME) => {
  return sessionStartContext(WORKSPACE_LINKS_CONSTRUCTOR, cwd, options);
};

layer(SESSION_STATE_LAYER)('WORKSPACE_LINKS_CONSTRUCTOR', (it) => {
  it.effect('is a built-in constructor named workspace-links that fails open on session starts and worktree tool calls', () => {
    return Effect.gen(function* () {
      const found = Array.findFirst(BUILT_IN_CONSTRUCTORS, (constructor) => {
        return constructor.name === 'workspace-links';
      });

      const rule = yield* Effect.fromResult(WORKSPACE_LINKS_CONSTRUCTOR.requireRule({}));

      assert.deepStrictEqual(
        Option.map(found, (constructor) => {
          return constructor.failMode;
        }),
        Option.some('open'),
      );
      assert.deepStrictEqual(rule.events, ['SessionStart', 'PreToolUse']);
    });
  });

  it.effect('adds nothing for a checkout that loads its own packages', () => {
    return Effect.gen(function* () {
      const root = yield* installedCheckout;

      const context = yield* startIn(root);

      assert.strictEqual(context, '');
    });
  });

  it.effect("tells the agent to run npm ci in a worktree that loads the main checkout's packages", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { main, worktree } = yield* worktreeOfInstalledCheckout;
      const mainSite = yield* fileSystem.realPath(path.join(main, 'apps', 'site'));

      const context = yield* startIn(path.join(worktree, 'apps', 'site'));

      assert.include(context, `This checkout (${worktree}) does not load its own workspace packages`);
      assert.include(context, `\`@acme/site\` resolves to ${mainSite}`);
      assert.include(context, `Run \`npm ci\` in ${worktree}`);
    });
  });

  it.effect('names the configured install command', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* worktreeOfInstalledCheckout;

      const context = yield* startIn(worktree, {
        ...ACME,
        installCommand: 'pnpm install --frozen-lockfile',
      });

      assert.include(context, `Run \`pnpm install --frozen-lockfile\` in ${worktree}`);
    });
  });

  it.effect('warns about a worktree whose node_modules is a symlink to the main checkout, naming where it leads', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { main, worktree } = yield* worktreeOfInstalledCheckout;
      const mainModules = yield* fileSystem.realPath(path.join(main, 'node_modules'));
      const mainSite = yield* fileSystem.realPath(path.join(main, 'apps', 'site'));
      yield* fileSystem.symlink(path.join(main, 'node_modules'), path.join(worktree, 'node_modules'));

      const context = yield* startIn(worktree);

      assert.include(context, `its node_modules is ${mainModules}`);
      assert.include(context, `\`@acme/site\` resolves to ${mainSite}`);
      assert.include(context, 'a `node_modules` symlink to another checkout does not help');
    });
  });

  it.effect('warns about a node_modules symlink into another checkout even without workspace packages', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const other = yield* temporaryDirectory({
        'node_modules/lib/index.js': '',
      });

      const root = yield* temporaryDirectory();
      yield* fileSystem.symlink(path.join(other, 'node_modules'), path.join(root, 'node_modules'));

      const context = yield* startIn(root);

      assert.include(context, `This checkout (${root}) does not load its own workspace packages: its node_modules is`);
    });
  });

  it.effect('names the first package in scope that resolves elsewhere and counts the rest', () => {
    return Effect.gen(function* () {
      const { worktree } = yield* worktreeOfInstalledCheckout;

      const context = yield* startIn(worktree);

      assert.include(context, '`@acme/site` resolves to');
      assert.include(context, 'and 1 more of its packages resolve elsewhere or not at all');
      assert.notInclude(context, 'eslint-stub');
    });
  });

  it.effect('reads every workspace package when no scope is configured', () => {
    return Effect.gen(function* () {
      const root = yield* installedCheckout;

      const context = yield* startIn(root, {});

      assert.include(context, '`eslint-stub` is not installed');
    });
  });

  it.effect('reads the workspaces the configured manifests glob names', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'modules/core/package.json': {
          name: '@acme/core',
        },
      });

      const context = yield* startIn(root, {
        manifests: 'modules/*/package.json',
      });

      assert.include(context, '`@acme/core` is not installed');
    });
  });

  it.effect('names a package that is not installed at all', () => {
    return Effect.gen(function* () {
      const root = yield* uninstalledCheckout;

      const context = yield* startIn(root);

      assert.include(context, '`@acme/site` is not installed');
    });
  });

  it.effect('treats pnpm’s links into node_modules/.pnpm/node_modules as the checkout’s own, and an unlinked workspace as normal', () => {
    return Effect.gen(function* () {
      const root = yield* managerCheckout('pnpm');
      yield* writeCheckout(root);
      yield* linkIntoPnpmStore(root, '@acme/ui', 'packages/ui');

      const context = yield* startIn(root);

      assert.strictEqual(context, '');
    });
  });

  it.effect('still warns about a pnpm worktree that loads the main checkout’s packages through its hidden module folder, naming pnpm’s install', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const main = yield* managerCheckout('pnpm');
      const worktree = path.join(main, '.claude', 'worktrees', 'agent');
      yield* writeCheckout(main);
      yield* linkIntoPnpmStore(main, '@acme/ui', 'packages/ui');
      yield* writeManagerCheckout(worktree, 'pnpm');
      yield* writeCheckout(worktree);
      const mainUi = yield* fileSystem.realPath(path.join(main, 'packages', 'ui'));

      const context = yield* startIn(worktree, {
        manifests: 'packages/ui/package.json',
      });

      assert.include(context, `This checkout (${worktree}) does not load its own workspace packages: \`@acme/ui\` resolves to ${mainUi}`);
      assert.include(context, `Run \`pnpm install --frozen-lockfile\` in ${worktree}`);
    });
  });

  it.effect('keeps naming an unlinked workspace of an installed npm checkout, which links every workspace', () => {
    return Effect.gen(function* () {
      const root = yield* managerCheckout('npm', {
        'node_modules/.package-lock.json': {},
      });

      yield* writeCheckout(root);

      const context = yield* startIn(root);

      assert.include(context, '`@acme/site` is not installed');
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

      const context = yield* startIn(root);

      assert.include(context, `Could not check that the checkout ${root} loads its own workspace packages`);
      assert.include(context, 'a workspace manifest is not JSON with a name');
    });
  });

  it.effect('says why when a workspace manifest is not JSON', () => {
    return Effect.gen(function* () {
      const root = yield* installedCheckout;
      yield* writeCheckout(root, {
        'packages/broken/package.json': '{ not json',
      });

      const context = yield* startIn(root);

      assert.include(context, 'a workspace manifest is not JSON with a name');
    });
  });

  it.effect('skips folders without a manifest and a missing workspace folder', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'package.json': {
          name: 'acme',
          workspaces: ['apps/*', 'packages/*'],
        },
        'packages/notes/README.md': '# Notes\n',
      });

      const context = yield* startIn(root);

      assert.strictEqual(context, '');
    });
  });

  it.effect('skips a plain file in a workspace folder', () => {
    return Effect.gen(function* () {
      const root = yield* installedCheckout;
      yield* writeCheckout(root, {
        'apps/notes.txt': 'junk',
        'packages/README.md': '# Packages\n',
      });

      const context = yield* startIn(root);

      assert.strictEqual(context, '');
    });
  });

  it.effect('says why when the workspaces cannot be listed', () => {
    return Effect.gen(function* () {
      const root = yield* uninstalledCheckout;

      const context = yield* startIn(root, PACKAGES).pipe(Effect.provideService(FileSystem.FileSystem, failingFileSystem('glob')));

      assert.include(context, `Could not check that the checkout ${root} loads its own workspace packages`);
      assert.include(context, 'NotFound');
    });
  });

  it.effect('says the check crashed when listing the workspaces dies', () => {
    return Effect.gen(function* () {
      const root = yield* uninstalledCheckout;

      const context = yield* startIn(root, PACKAGES).pipe(Effect.provideService(FileSystem.FileSystem, dyingFileSystem('glob', 'the glob crashed')));

      assert.include(context, `Could not check that the checkout ${root} loads its own workspace packages`);
      assert.include(context, 'the check crashed');
      assert.include(context, 'the glob crashed');
    });
  });

  it.effect('stops a check that takes too long and starts the session with the manual steps', () => {
    return Effect.gen(function* () {
      const root = yield* uninstalledCheckout;

      const session = yield* startIn(root, PACKAGES).pipe(Effect.provideService(FileSystem.FileSystem, hangingFileSystem('glob')), Effect.forkScoped);

      yield* TestClock.adjust(Duration.seconds(6));
      const context = yield* Fiber.join(session);

      assert.include(context, 'the check took longer than 6s');
      assert.include(context, "run the project's install command in it first");
    });
  });
});
