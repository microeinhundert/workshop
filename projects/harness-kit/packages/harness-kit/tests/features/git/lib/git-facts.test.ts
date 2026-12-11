import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { Effect, Layer } from 'effect';

import { GitReads } from '#src/features/git/api/git-reads.ts';
import { defaultBranch } from '#src/features/git/lib/git-facts.ts';
import { folderLocation } from '#src/features/git/model/git-location.ts';
import { clonedRepository } from '#tests/helpers/git-repositories.ts';

layer(GitReads.layerNoDeps.pipe(Layer.provideMerge(NodeServices.layer)))('defaultBranch', (it) => {
  it.effect('names the branch the remote HEAD points at, else main', () => {
    return Effect.gen(function* () {
      const { root } = yield* clonedRepository();
      const unset = yield* defaultBranch(folderLocation(root), 'origin');
      yield* git(root, ['push', '--quiet', 'origin', 'main:trunk']);
      yield* git(root, ['fetch', '--quiet', 'origin']);
      yield* git(root, ['remote', 'set-head', 'origin', 'trunk']);
      const set = yield* defaultBranch(folderLocation(root), 'origin');

      assert.deepStrictEqual([unset, set], ['main', 'trunk']);
    });
  });

  it.effect('reads it when a local branch makes the short name ambiguous and when the remote name holds a slash', () => {
    return Effect.gen(function* () {
      const { origin, root } = yield* clonedRepository();
      yield* git(root, ['push', '--quiet', 'origin', 'main:trunk']);
      yield* git(root, ['fetch', '--quiet', 'origin']);
      yield* git(root, ['remote', 'set-head', 'origin', 'trunk']);
      yield* git(root, ['branch', 'origin/trunk']);
      yield* git(root, ['remote', 'add', 'team/upstream', origin]);
      yield* git(root, ['fetch', '--quiet', 'team/upstream']);
      yield* git(root, ['remote', 'set-head', 'team/upstream', 'trunk']);

      const ambiguous = yield* defaultBranch(folderLocation(root), 'origin');
      const slashed = yield* defaultBranch(folderLocation(root), 'team/upstream');

      assert.deepStrictEqual([ambiguous, slashed], ['trunk', 'trunk']);
    });
  });
});
