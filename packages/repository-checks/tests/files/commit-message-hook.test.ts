import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { Effect, FileSystem, Path } from 'effect';

import { addHook, commit, hookedRepository, repositoryBeforeHook, switchOn } from '#tests/helpers/hooked-repositories.ts';

// A live clock, since every process is bounded by a real deadline.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Commit message hook', (it) => {
  it.effect('refuses a wrong subject and passes a right one, in a repository and in a worktree of it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* hookedRepository;
      const worktree = path.join(root, 'node_modules/worktree');
      yield* git(root, ['worktree', 'add', '--quiet', worktree]);
      yield* fileSystem.makeDirectory(path.join(worktree, 'node_modules'));

      const refused = yield* commit(root, ['--message', 'Turn the gears']);
      const passed = yield* commit(root, ['--message', 'feat(widgets): turn the gears\n\nBy hand.']);
      const refusedInWorktree = yield* commit(worktree, ['--message', 'feat(gears): turn them']);
      const passedInWorktree = yield* commit(worktree, ['--message', 'fix(widgets): oil the gears']);

      assert.isTrue(refused.isRefused);
      assert.strictEqual(refused.newest, 'Add the hook');
      assert.include(refused.stderr, '"Turn the gears" does not follow Conventional Commits.');
      assert.deepStrictEqual(passed, {
        isRefused: false,
        newest: 'feat(widgets): turn the gears',
        stderr: '',
      });
      assert.strictEqual(refusedInWorktree.newest, 'Add the hook');
      assert.include(refusedInWorktree.stderr, '`gears` is not a scope.');
      assert.deepStrictEqual(passedInWorktree, {
        isRefused: false,
        newest: 'fix(widgets): oil the gears',
        stderr: '',
      });
    });
  });

  it.effect('passes the merge, fixup, squash, amend and revert messages git writes', () => {
    return Effect.gen(function* () {
      const root = yield* hookedRepository;
      yield* git(root, ['switch', '--quiet', '--create', 'side']);
      yield* commit(root, ['--message', 'feat: work on the side']);
      yield* git(root, ['switch', '--quiet', 'main']);

      yield* git(root, ['merge', '--quiet', '--no-ff', '--no-edit', 'side']);
      const merged = yield* git(root, ['log', '-1', '--format=%s']);
      const fixup = yield* commit(root, ['--fixup', 'side']);
      const squash = yield* commit(root, ['--squash', 'side', '--message', 'More.']);

      const amend = yield* commit(root, ['--fixup', 'reword:side'], {
        GIT_EDITOR: 'true',
      });

      const revert = yield* commit(root, ['--message', 'Revert "feat: work on the side"']);

      assert.strictEqual(merged, "Merge branch 'side'");
      assert.strictEqual(fixup.newest, 'fixup! feat: work on the side');
      assert.strictEqual(squash.newest, 'squash! feat: work on the side');
      assert.strictEqual(amend.newest, 'amend! feat: work on the side');
      assert.strictEqual(revert.newest, 'Revert "feat: work on the side"');
    });
  });

  it.effect('reads a message as git does: without an editor’s comments, with a line that only looks like one, and none where it was emptied', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* hookedRepository;
      const editor = path.join(root, 'node_modules/editor.sh');
      yield* fileSystem.writeFileString(editor, String.raw`printf '\n# A comment\nTurn the gears\n' > "$1"`);
      yield* fileSystem.writeFileString(path.join(root, 'projects/widgets/AGENTS.md'), '# Gears\n');

      const edited = yield* commit(root, [], {
        GIT_EDITOR: `sh ${editor}`,
      });

      const numbered = yield* commit(root, ['--message', '#12 turn the gears', '--message', 'feat: body text']);

      const emptied = yield* commit(root, ['--all', '--verbose'], {
        GIT_EDITOR: 'true',
      });

      assert.include(edited.stderr, '"Turn the gears" does not follow');
      assert.include(numbered.stderr, '"#12 turn the gears" does not follow');
      assert.notInclude(emptied.stderr, 'does not follow');
      assert.isTrue(emptied.isRefused);
    });
  });

  it.effect('leaves a worktree from before the hook as it was: every message passes without a word', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repositoryBeforeHook;
      const older = path.join(root, 'node_modules/older');
      yield* git(root, ['worktree', 'add', '--quiet', older]);
      yield* addHook(root);
      yield* switchOn(root);

      const outcome = yield* commit(older, ['--message', 'Turn the gears']);

      assert.deepStrictEqual(outcome, {
        isRefused: false,
        newest: 'Turn the gears',
        stderr: '',
      });
    });
  });

  it.effect('leaves each checkout to its own copy where git is given the absolute path of the main checkout’s: none in one from before the hook', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* repositoryBeforeHook;
      const older = path.join(root, 'node_modules/older');
      const newer = path.join(root, 'node_modules/newer');
      yield* git(root, ['worktree', 'add', '--quiet', older]);
      yield* addHook(root);
      yield* git(root, ['worktree', 'add', '--quiet', newer]);
      yield* fileSystem.makeDirectory(path.join(newer, 'node_modules'));
      yield* git(root, ['config', 'core.hooksPath', path.join(root, '.githooks')]);

      const inMain = yield* commit(root, ['--message', 'Turn the gears']);
      const inOlder = yield* commit(older, ['--message', 'Turn the gears']);

      const inNewer = yield* commit(newer, ['--message', 'Turn the gears'], {
        CDPATH: root,
      });

      yield* fileSystem.writeFileString(path.join(newer, '.githooks/commit-msg'), '#!/bin/sh\necho "The copy of $PWD read $1" >&2\n');
      const byItsCopy = yield* commit(newer, ['--message', 'Turn the gears']);

      assert.isTrue(inMain.isRefused);
      assert.include(inMain.stderr, '"Turn the gears" does not follow Conventional Commits.');
      assert.deepStrictEqual(inOlder, {
        isRefused: false,
        newest: 'Turn the gears',
        stderr: '',
      });
      assert.isTrue(inNewer.isRefused);
      assert.include(inNewer.stderr, '"Turn the gears" does not follow Conventional Commits.');
      assert.isFalse(byItsCopy.isRefused);
      assert.match(byItsCopy.stderr, /^The copy of \S+\/newer read \S+\/COMMIT_EDITMSG\n$/u);
    });
  });

  it.effect('lets a commit through with a note where the check cannot run', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* hookedRepository;

      yield* fileSystem.remove(path.join(root, 'packages/repository-checks'));
      const broken = yield* commit(root, ['--message', 'Turn the gears']);
      yield* fileSystem.remove(path.join(root, 'node_modules'), {
        recursive: true,
      });
      const uninstalled = yield* commit(root, ['--message', 'Turn them again']);

      assert.strictEqual(broken.newest, 'Turn the gears');
      assert.include(broken.stderr, 'commit-msg: this subject was not checked: the check ended with exit code 1');
      assert.strictEqual(uninstalled.newest, 'Turn them again');
      assert.include(uninstalled.stderr, `commit-msg: this subject was not checked: the packages are not installed here (npm ci --prefix ${root}).`);
    });
  });

  it.effect('gives no verdict by the scopes of the checkout around a worktree whose own manifest is broken', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* hookedRepository;
      const worktree = path.join(root, 'node_modules/worktree');
      yield* git(root, ['worktree', 'add', '--quiet', worktree]);
      yield* fileSystem.makeDirectory(path.join(worktree, 'node_modules'));
      yield* fileSystem.writeFileString(path.join(worktree, 'package.json'), '<<<<<<< HEAD\n');

      const outcome = yield* commit(worktree, ['--message', 'feat(gears): turn them']);

      assert.strictEqual(outcome.newest, 'feat(gears): turn them');
      assert.include(outcome.stderr, 'commit-msg: this subject was not checked: the check ended with exit code 2');
    });
  });
});
