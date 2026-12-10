import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Exit, FileSystem, Path } from 'effect';

import { checkedPullRequest, checkIn, messageOf } from '#tests/helpers/checked-repository.ts';

layer(NodeServices.layer)("Repository check of the workflow's copy", (it) => {
  it.effect('passes a repository whose copy of the workflow is the one release-kit ships', () => {
    return Effect.gen(function* () {
      const pull = yield* checkedPullRequest({
        'README.md': 'The repository.\n',
      });

      const exit = yield* checkIn(pull);

      assert.isTrue(Exit.isSuccess(exit), messageOf(exit));
    });
  });

  it.effect('fails a repository with no copy of the workflow, naming where it goes and how to write it', () => {
    return Effect.gen(function* () {
      const pull = yield* checkedPullRequest({}, ['.github/workflows/release-kit.yml']);

      const exit = yield* checkIn(pull);
      const message = messageOf(exit);

      assert.include(message, `the repository has no copy of the workflow the installed release-kit ships at \`.github/workflows/release-kit.yml\``);
      assert.include(message, 'npx release-kit workflow');
    });
  });

  it.effect('fails a copy of the workflow that differs from the one release-kit ships, as after a dependency update', () => {
    return Effect.gen(function* () {
      const pull = yield* checkedPullRequest({
        '.github/workflows/release-kit.yml': 'name: release-kit\n',
      });

      const exit = yield* checkIn(pull);
      const message = messageOf(exit);

      assert.include(message, `\`.github/workflows/release-kit.yml\` differs from the workflow the installed release-kit ships`);
      assert.include(message, 'npx release-kit workflow');
    });
  });

  it.effect('fails where it cannot read the copy, naming it', () => {
    return Effect.gen(function* () {
      const pull = yield* checkedPullRequest({}, ['.github/workflows/release-kit.yml']);
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const copy = path.join(pull.root, '.github', 'workflows', 'release-kit.yml');
      yield* fileSystem.makeDirectory(copy, {
        recursive: true,
      });

      const exit = yield* checkIn(pull);

      assert.include(messageOf(exit), `release-kit cannot read the repository's copy of its workflow, ${copy}`);
    });
  });
});
