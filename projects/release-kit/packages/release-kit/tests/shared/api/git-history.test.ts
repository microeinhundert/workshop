import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Option } from 'effect';

import { changedPaths, fileAt, mergeBase, nearestTag } from '#src/shared/api/git-history.ts';
import { committedRepository } from '#tests/helpers/changesets-repository.ts';

/**
 * A repository of one committed file, `CHANGELOG.md`.
 */
const changelogRepository = () => {
  return committedRepository({
    'CHANGELOG.md': '# @acme/widgets\n',
  });
};

layer(NodeServices.layer)('git history', (it) => {
  it.effect("reads a file's text at a revision as written, and none where the revision does not hold it", () => {
    return Effect.gen(function* () {
      const root = yield* changelogRepository();

      const present = yield* fileAt(root, 'HEAD', 'CHANGELOG.md');
      const absent = yield* fileAt(root, 'HEAD', 'packages/widgets/CHANGELOG.md');

      assert.deepStrictEqual([present, absent], [Option.some('# @acme/widgets\n'), Option.none()]);
    });
  });

  it.effect('fails a file read at a revision the checkout does not have, rather than reading it as absent', () => {
    return Effect.gen(function* () {
      const root = yield* changelogRepository();

      const failure = yield* fileAt(root, 'origin/missing', 'CHANGELOG.md').pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'GitCommandFailed');
      assert.include(failure.message, 'origin/missing');
    });
  });

  it.effect('finds the merge base of a revision, and names a revision the checkout does not have', () => {
    return Effect.gen(function* () {
      const root = yield* changelogRepository();
      const head = yield* git(root, ['rev-parse', 'HEAD']);

      const found = yield* mergeBase(root, 'main');
      const failure = yield* mergeBase(root, 'origin/missing').pipe(Effect.flip);

      assert.strictEqual(found, head);
      assert.include(failure.message, '`origin/missing`');
      assert.include(failure.fix, 'fetch-depth: 0');
    });
  });

  it.effect('says a revision shares no history with the checkout when it has none in common', () => {
    return Effect.gen(function* () {
      const root = yield* changelogRepository();

      yield* git(root, ['switch', '--quiet', '--orphan', 'unrelated']);
      yield* git(root, ['commit', '--quiet', '--allow-empty', '--message', 'Unrelated']);

      const failure = yield* mergeBase(root, 'main').pipe(Effect.flip);

      assert.include(failure.message, 'The checkout has no history in common with `main`');
    });
  });

  it.effect('lists the files changed since a commit', () => {
    return Effect.gen(function* () {
      const root = yield* changelogRepository();
      const start = yield* git(root, ['rev-parse', 'HEAD']);

      yield* git(root, ['rm', '--quiet', 'CHANGELOG.md']);
      yield* git(root, ['commit', '--quiet', '--message', 'Drop']);

      const changed = yield* changedPaths(root, start);

      assert.deepStrictEqual(changed, ['CHANGELOG.md']);
    });
  });

  it.effect('finds the nearest matching tag, none in a checkout without one, and fails outside a checkout', () => {
    return Effect.gen(function* () {
      const tagged = yield* changelogRepository();
      const untagged = yield* changelogRepository();
      const outside = yield* temporaryDirectory();

      yield* git(tagged, ['tag', 'widgets@1.0.0']);

      const found = yield* nearestTag(tagged, 'widgets@*');
      const none = yield* nearestTag(untagged, 'widgets@*');
      const failure = yield* nearestTag(outside, 'widgets@*').pipe(Effect.flip);

      assert.deepStrictEqual([found, none], [Option.some('widgets@1.0.0'), Option.none()]);
      assert.strictEqual(failure._tag, 'GitCommandFailed');
    });
  });
});
