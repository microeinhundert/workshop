import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, Option, Path } from 'effect';

import { repositoryRoot } from '#src/features/project/api/repository-root.ts';
import { withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * A repository with a nested folder, `packages/app/src`.
 */
const REPOSITORY = {
  '.git/HEAD': 'ref: refs/heads/main\n',
  'packages/app/src/index.ts': '',
};

/**
 * How many folders this test file lies below the root of the repository it is checked out in.
 */
const DEPTH_IN_REPOSITORY = ['..', '..', '..', '..', '..', '..'];

layer(NodeServices.layer)('repositoryRoot', (it) => {
  it.effect('climbs from a subfolder to the repository root', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(REPOSITORY);

      const found = yield* repositoryRoot(Option.some(`${root}/packages/app/src`)).pipe(withEnvironment({}));

      assert.strictEqual(found, root);
    });
  });

  it.effect('keeps a folder outside any repository', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'notes.md': '',
      });

      const found = yield* repositoryRoot(Option.some(folder)).pipe(withEnvironment({}));

      assert.strictEqual(found, folder);
    });
  });

  it.effect('ignores a repository rooted at $HOME', () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/main\n',
        'work/notes.md': '',
      });

      const found = yield* repositoryRoot(Option.some(`${home}/work`)).pipe(
        withEnvironment({
          HOME: home,
        }),
      );

      assert.strictEqual(found, `${home}/work`);
    });
  });

  it.effect('resolves CLAUDE_PROJECT_DIR to its repository root before the payload cwd', () => {
    return Effect.gen(function* () {
      const project = yield* temporaryDirectory(REPOSITORY);
      const other = yield* temporaryDirectory(REPOSITORY);

      const found = yield* repositoryRoot(Option.some(`${other}/packages/app`)).pipe(
        withEnvironment({
          CLAUDE_PROJECT_DIR: `${project}/packages/app`,
        }),
      );

      assert.strictEqual(found, project);
    });
  });

  it.effect('resolves the payload cwd to its repository root without CLAUDE_PROJECT_DIR', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(REPOSITORY);

      const found = yield* repositoryRoot(Option.some(`${root}/packages`)).pipe(withEnvironment({}));

      assert.strictEqual(found, root);
    });
  });

  it.effect('falls back to the process working directory without CLAUDE_PROJECT_DIR or a payload', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const found = yield* repositoryRoot(Option.none()).pipe(withEnvironment({}));

      assert.strictEqual(found, path.resolve(import.meta.dirname, ...DEPTH_IN_REPOSITORY));
    });
  });
});
