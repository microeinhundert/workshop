import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { Effect, Path } from 'effect';

import { clonedRepository } from '#tests/helpers/git-repositories.ts';

layer(NodeServices.layer)('clonedRepository', (it) => {
  it.effect('clones a repository named clone by default, on main and tracking origin/main', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { first, origin, root } = yield* clonedRepository();
      const upstream = yield* git(root, ['rev-parse', '--abbrev-ref', 'main@{upstream}']);
      const pushed = yield* git(root, ['rev-parse', 'origin/main']);

      assert.deepStrictEqual([path.basename(root), path.basename(origin), upstream, pushed], ['clone', 'clone.git', 'origin/main', first]);
    });
  });

  it.effect('names the clone and its origin after the given repository name', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { origin, root } = yield* clonedRepository('web-app');
      const url = yield* git(root, ['remote', 'get-url', 'origin']);

      assert.deepStrictEqual([path.basename(root), path.basename(origin), url], ['web-app', 'web-app.git', origin]);
    });
  });
});
