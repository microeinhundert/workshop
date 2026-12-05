import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Path, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { hasPendingRelease } from '#tooling/release/release-plan.ts';

/**
 * The package's folder, three folders above this file's folder.
 */
const PACKAGE_ROOT = ['..', '..', '..'];

/**
 * The Changesets command line the repository installs (four folders above the package), which the fixture's release plan is read with, as the release
 * workflow reads it.
 */
const CHANGESET_BIN = [...PACKAGE_ROOT, '..', '..', '..', '..', 'node_modules', '@changesets', 'cli', 'bin.js'];

/**
 * Writes a file, with its folders, below a folder.
 */
const write = Effect.fnUntraced(function* (folder: string, name: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(folder, name);

  yield* fileSystem.makeDirectory(path.dirname(file), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(file, text);
});

/**
 * Runs a command in a folder and fails unless it exits with 0.
 */
const run = Effect.fnUntraced(function* (folder: string, command: string, args: readonly string[]) {
  const result = yield* runProcess(
    ChildProcess.make(command, args, {
      cwd: folder,
      extendEnv: true,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );

  assert.strictEqual(result.exitCode, 0, result.stdout + result.stderr);

  return result;
});

/**
 * A workspace as the repository has it: a publishable package with a `version` and a private one without, a Changesets
 * configuration, and a git history on `main`, which Changesets reads. A changeset for each given package is pending.
 */
const fixture = Effect.fnUntraced(function* (changesetPackages: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  yield* write(folder, 'package.json', '{ "name": "fixture", "private": true, "workspaces": ["packages/*"] }');
  // Without a lockfile Changesets finds no workspaces.
  yield* write(folder, 'package-lock.json', '{ "lockfileVersion": 3 }');
  yield* write(folder, 'packages/published/package.json', '{ "name": "published", "version": "1.0.0" }');
  yield* write(folder, 'packages/internal/package.json', '{ "name": "internal", "private": true }');
  yield* write(folder, '.changeset/config.json', '{ "baseBranch": "main", "commit": false, "access": "public" }');
  yield* run(folder, 'git', ['init', '--quiet', '--initial-branch', 'main']);
  yield* run(folder, 'git', ['add', '--all']);
  yield* run(folder, 'git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', 'commit', '--quiet', '--message', 'init']);

  yield* Effect.forEach(
    changesetPackages,
    (name, index) => {
      return write(folder, `.changeset/note-${index}.md`, `---\n'${name}': patch\n---\n\nA note.\n`);
    },
    {
      concurrency: 1,
    },
  );

  return folder;
});

/**
 * The release plan Changesets writes for a fixture, read by the check as the release workflow reads it, and what the
 * check says about it.
 */
const pendingIn = Effect.fnUntraced(function* (folder: string) {
  const path = yield* Path.Path;
  const plan = path.join(folder, 'plan.json');

  yield* run(folder, 'node', [path.join(import.meta.dirname, ...CHANGESET_BIN), 'status', '--output', plan]);

  const checked = yield* runProcess(
    ChildProcess.make('node', [path.join(import.meta.dirname, ...PACKAGE_ROOT, 'tooling', 'release', 'pending-release.ts')], {
      cwd: folder,
      env: {
        RELEASE_PLAN: plan,
      },
      extendEnv: true,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );

  assert.strictEqual(checked.exitCode, 0, checked.stderr);

  return String.trim(checked.stdout);
});

layer(NodeServices.layer)('Pending release check', (it) => {
  it.effect('counts a changeset that names a package Changesets versions as pending', () => {
    return Effect.gen(function* () {
      const folder = yield* fixture(['published']);

      const pending = yield* pendingIn(folder);

      assert.strictEqual(pending, 'true');
    });
  });

  it.effect('does not count a changeset that names only a workspace Changesets never versions, which `changeset version` would leave in place', () => {
    return Effect.gen(function* () {
      const folder = yield* fixture(['internal']);

      const pending = yield* pendingIn(folder);

      assert.strictEqual(pending, 'false');
    });
  });

  it.effect('counts a changeset for a versioned package pending beside one for an unversioned workspace', () => {
    return Effect.gen(function* () {
      const folder = yield* fixture(['internal', 'published']);

      const pending = yield* pendingIn(folder);

      assert.strictEqual(pending, 'true');
    });
  });

  it.effect('counts nothing pending without a changeset', () => {
    return Effect.gen(function* () {
      const folder = yield* fixture([]);

      const pending = yield* pendingIn(folder);

      assert.strictEqual(pending, 'false');
    });
  });

  it('reads a plan that lists releases as pending and one that lists none as not', () => {
    const withRelease = {
      releases: [
        {
          name: 'published',
        },
      ],
    };

    assert.deepStrictEqual(
      [
        hasPendingRelease(withRelease),
        hasPendingRelease({
          releases: Array.empty(),
        }),
      ],
      [true, false],
    );
  });
});
