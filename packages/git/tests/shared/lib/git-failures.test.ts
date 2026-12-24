import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { GitRefused, saysNoRepository } from '#src/shared/lib/git-failures.ts';
import { isIgnored } from '#src/shared/lib/working-copy.ts';
import { git, hermeticGit } from '#tests/helpers/hermetic-git.ts';
import { temporaryDirectory } from '#tests/helpers/temporary-directory.ts';
import { DEADLINE } from '#tests/helpers/working-copy-repository.ts';

/**
 * The refusal of a git asked whether it ignores a path in a folder.
 */
const refusalIn = Effect.fnUntraced(function* (folder: string) {
  const failure = yield* Effect.flip(hermeticGit(isIgnored(folder, '.env', DEADLINE)));

  assert.instanceOf(failure.reason, GitRefused);

  return failure.reason;
});

// A live clock, since the deadline of a bounded process only a real clock fires.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('saysNoRepository', (it) => {
  it.effect('is true for git’s refusal in a folder that lies in no repository', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const refusal = yield* refusalIn(folder);

      assert.isTrue(saysNoRepository(refusal));
    });
  });

  it.effect('is false for a `.git` file that points nowhere, which git also calls no repository', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();

      yield* fileSystem.writeFileString(path.join(folder, '.git'), `gitdir: ${path.join(folder, 'missing')}\n`);

      const refusal = yield* refusalIn(folder);

      assert.include(refusal.stderr, 'not a git repository');
      assert.isFalse(saysNoRepository(refusal));
    });
  });

  it.effect('is false for a repository git cannot read', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();

      yield* git(folder, ['init', '--quiet']);
      yield* fileSystem.writeFileString(path.join(folder, '.git', 'index'), 'no index\n');

      const refusal = yield* refusalIn(folder);

      assert.isFalse(saysNoRepository(refusal));
    });
  });
});
