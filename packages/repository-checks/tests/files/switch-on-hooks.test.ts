import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { gitRead } from '@microeinhundert/git';
import { git, hermeticGit } from '@microeinhundert/git/testing';
import { Effect, FileSystem, Option, Path, pipe, String } from 'effect';

import { addHook, DEADLINE, repositoryBeforeHook, switchOn } from '#tests/helpers/hooked-repositories.ts';

/**
 * Where these cases put a worktree of a repository, by its path from the root: in a folder git ignores.
 */
const WORKTREE = 'node_modules/worktree';

/**
 * A repository that holds the hook, as a fresh clone does, before an install.
 */
const freshRepository = Effect.gen(function* () {
  const root = yield* repositoryBeforeHook;

  yield* addHook(root);

  return root;
});

/**
 * The hooks path git reads in a checkout, whatever file it is set in.
 */
const hooksPath = (checkout: string) => {
  return hermeticGit(gitRead(checkout, ['config', '--get', 'core.hooksPath'], DEADLINE));
};

// A live clock, since every process is bounded by a real deadline.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Switching the hooks on', (it) => {
  it.effect('names the hooks folder by its path from the checkout, without a word, and a second time too', () => {
    return Effect.gen(function* () {
      const root = yield* freshRepository;

      const first = yield* switchOn(root);
      const second = yield* switchOn(root);
      const setting = yield* git(root, ['config', '--local', '--get-all', 'core.hooksPath']);

      assert.strictEqual(setting, '.githooks');
      assert.strictEqual(first.stderr + first.stdout + second.stderr + second.stdout, '');
    });
  });

  it.effect.each([
    {
      own: '.husky',
    },
    {
      own: '',
    },
    {
      own: '/no/such/folder/.githooks',
    },
  ])('keeps a hooks path a person has set to "$own", and says so', ({ own }) => {
    return Effect.gen(function* () {
      const root = yield* freshRepository;
      yield* git(root, ['config', 'core.hooksPath', own]);

      const run = yield* switchOn(root);
      const setting = yield* hooksPath(root);

      assert.deepStrictEqual(setting, Option.some(own));
      assert.include(run.stderr, `core.hooksPath is "${own}" here`);
      assert.strictEqual<number>(run.exitCode, 0);
    });
  });

  it.effect.each([
    {
      own: 'node_modules/other/.githooks',
      whose: 'another clone’s hooks',
    },
    {
      own: 'scripts',
      whose: 'another folder of this clone',
    },
    {
      own: 'projects/.githooks',
      whose: 'a namesake below the root',
    },
  ])('keeps the absolute path of $whose, and says so', ({ own }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* freshRepository;
      const other = yield* freshRepository;
      yield* fileSystem.rename(other, path.join(root, 'node_modules/other'));
      const absolute = path.join(root, own);
      yield* git(root, ['config', 'core.hooksPath', absolute]);

      const run = yield* switchOn(root);
      const setting = yield* hooksPath(root);

      assert.deepStrictEqual(setting, Option.some(absolute));
      assert.include(run.stderr, `core.hooksPath is "${absolute}" here`);
    });
  });

  it.effect.each([
    {
      installed: '.',
      named: '.',
    },
    {
      installed: '.',
      named: WORKTREE,
    },
    {
      installed: WORKTREE,
      named: '.',
    },
    {
      installed: WORKTREE,
      named: WORKTREE,
    },
  ])('sets the absolute path of this clone’s hooks in "$named" back from an install in "$installed", without a word', ({ installed, named }) => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* freshRepository;
      yield* git(root, ['worktree', 'add', '--quiet', WORKTREE]);
      yield* git(root, ['config', 'core.hooksPath', path.join(root, named, '.githooks')]);

      const run = yield* switchOn(path.join(root, installed));
      const setting = yield* git(root, ['config', '--local', '--get-all', 'core.hooksPath']);

      assert.strictEqual(setting, '.githooks');
      assert.strictEqual(run.stderr + run.stdout, '');
    });
  });

  it.effect.each([
    {
      isKept: false,
      shared: '.githooks',
    },
    {
      isKept: true,
      shared: '.husky',
    },
  ])('takes such a path out of a worktree’s own configuration, where the clone’s "$shared" then holds', ({ isKept, shared }) => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* freshRepository;
      const worktree = path.join(root, WORKTREE);
      yield* git(root, ['worktree', 'add', '--quiet', worktree]);
      yield* git(root, ['config', 'extensions.worktreeConfig', 'true']);
      yield* git(root, ['config', 'core.hooksPath', shared]);
      yield* git(worktree, ['config', '--worktree', 'core.hooksPath', path.join(root, '.githooks')]);

      const run = yield* switchOn(worktree);
      const setting = yield* hooksPath(worktree);
      const sharedAfter = yield* hooksPath(root);

      assert.deepStrictEqual([setting, sharedAfter], [Option.some(shared), Option.some(shared)]);
      assert.strictEqual(pipe(run.stderr, String.includes(`core.hooksPath is "${shared}" here`)), isKept);
    });
  });

  it.effect('keeps the hooks a person has put into the repository’s own folder, and says so', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* freshRepository;
      const hook = path.join(root, '.git/hooks/pre-push');
      yield* fileSystem.makeDirectory(path.dirname(hook), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(hook, '#!/bin/sh\n', {
        mode: 0o755,
      });

      const run = yield* switchOn(root);
      const setting = yield* hooksPath(root);

      assert.deepStrictEqual(setting, Option.none());
      assert.include(run.stderr, '.git/hooks/pre-push');
    });
  });

  it.effect('changes nothing in CI', () => {
    return Effect.gen(function* () {
      const root = yield* freshRepository;

      const run = yield* switchOn(root, {
        CI: 'true',
      });

      const setting = yield* hooksPath(root);

      assert.deepStrictEqual(setting, Option.none());
      assert.strictEqual(run.stderr, '');
    });
  });

  it.effect('changes nothing outside a git checkout, nor in one whose root is another folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* freshRepository;
      const outer = path.join(root, 'outer');
      yield* fileSystem.makeDirectory(outer);
      yield* fileSystem.rename(path.join(root, 'scripts'), path.join(outer, 'scripts'));

      const nested = yield* switchOn(outer);
      const setting = yield* hooksPath(root);
      yield* fileSystem.remove(path.join(root, '.git'), {
        recursive: true,
      });
      const outside = yield* switchOn(outer);

      assert.deepStrictEqual(setting, Option.none());
      assert.strictEqual(nested.stderr + outside.stderr, '');
      assert.strictEqual<number>(outside.exitCode, 0);
    });
  });
});
