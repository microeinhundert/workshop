import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { ownCommitMessages } from '#src/shared/lib/github-commits.ts';
import { BY_GITHUB, git } from '#tests/helpers/hermetic-git.ts';
import { DEADLINE, repository } from '#tests/helpers/working-copy-repository.ts';

// A live clock, since the deadline of a bounded process only a real clock fires.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('GitHub commits messages', (it) => {
  it.effect('ownCommitMessages gives the whole messages of the branch’s own commits, newest first, and of a merged branch the merge alone', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      yield* git(root, ['switch', '--quiet', '--create', 'side']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Beside']);
      yield* git(root, ['switch', '--quiet', '--create', 'topic', 'main']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'First\n\nIts body.\n\nIts end.']);
      yield* git(root, ['merge', '--quiet', '--message', 'Take the side in', 'side']);

      const messages = yield* ownCommitMessages(root, 'main', DEADLINE);
      const none = yield* ownCommitMessages(root, 'topic', DEADLINE);
      const failure = yield* Effect.flip(ownCommitMessages(root, '--all', DEADLINE));

      assert.deepStrictEqual(messages, ['Take the side in\n', 'First\n\nIts body.\n\nIts end.\n']);
      assert.deepStrictEqual(none, []);
      assert.strictEqual(failure.reason._tag, 'GitRefused');
    });
  });

  it.effect('ownCommitMessages leaves out the message of a commit GitHub made', () => {
    return Effect.gen(function* () {
      const root = yield* repository();
      yield* git(root, ['branch', 'start']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Merged'], BY_GITHUB);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Own']);

      const messages = yield* ownCommitMessages(root, 'start', DEADLINE);

      assert.deepStrictEqual(messages, ['Own\n']);
    });
  });
});
