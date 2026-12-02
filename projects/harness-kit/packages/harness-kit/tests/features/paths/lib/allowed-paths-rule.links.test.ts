import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem } from 'effect';

import { editRefusals, opsPolicies } from '#tests/helpers/ops-project.ts';
import { answerTo, editIn } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('allowed-paths on links and parent folders', (it) => {
  it.effect('follows .. physically: refuses one from a tree into src and through a missing folder, lets one into a tree and out of the repository through', () => {
    return Effect.gen(function* () {
      const { list, root } = yield* opsPolicies();
      const files = ['ayedo/../src/app.rb', 'ayedo/missing/../../src/app.rb', 'src/../ayedo/app.yaml', 'ayedo/../../outside.txt'];

      const refused = yield* editRefusals(list, root, {
        files,
      });

      assert.deepStrictEqual(refused, [true, true, false, false]);
    });
  });

  it.effect('follows symbolic links: refuses a tree folder or file linked to src, lets a link from outside into a tree and one out of the repository through', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { list, root } = yield* opsPolicies();
      const outside = yield* temporaryDirectory();

      yield* fileSystem.symlink(`${root}/src`, `${root}/ayedo/linked-src`);
      yield* fileSystem.symlink(`${root}/src/app.rb`, `${root}/ayedo/linked.yaml`);
      yield* fileSystem.symlink(`${root}/ayedo`, `${outside}/into-tree`);
      yield* fileSystem.symlink(outside, `${root}/ayedo/elsewhere`);

      const files = ['ayedo/linked-src/app.rb', 'ayedo/linked.yaml', `${outside}/into-tree/app.yaml`, 'ayedo/elsewhere/x.txt', 'ayedo/linked-src/../src/app.rb'];

      const refused = yield* editRefusals(list, root, {
        files,
      });

      assert.deepStrictEqual(refused, [true, true, false, false, true]);
    });
  });

  it.effect('judges the path as written when it does not resolve symbolic links', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const { list, root } = yield* opsPolicies({
        resolveSymlinks: false,
      });

      yield* fileSystem.symlink(`${root}/src`, `${root}/ayedo/linked-src`);

      const refused = yield* editRefusals(list, root, {
        files: ['ayedo/linked-src/app.rb'],
      });

      assert.deepStrictEqual(refused, [false]);
    });
  });

  it.effect('fails closed in its stack when it cannot tell where a file lies', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { list, root } = yield* opsPolicies();

      yield* fileSystem.symlink(`${root}/ayedo/loop-b`, `${root}/ayedo/loop-a`);
      yield* fileSystem.symlink(`${root}/ayedo/loop-a`, `${root}/ayedo/loop-b`);

      const answer = yield* answerTo(list, editIn(root, 'Edit', 'ayedo/loop-a/x.yaml'));

      assert.include(answer, 'Policy manifest-edits could not decide');
    });
  });
});
