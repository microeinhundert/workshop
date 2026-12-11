import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { builtSiteOf } from '@microeinhundert/docs/tests/helpers/built-site.ts';
import { internalMentionsIn } from '@microeinhundert/docs/tests/helpers/internal-names.ts';
import { Effect, Path } from 'effect';

layer(NodeServices.layer)('The workspace-checks site as it is built', (it) => {
  it.effect("names no package of the monorepo but workspace-checks' own, and no path into the monorepo", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const site = yield* builtSiteOf(path.resolve(import.meta.dirname, '..', '..'));

      const problems = yield* internalMentionsIn('@microeinhundert/workspace-checks', [site]);

      assert.deepStrictEqual(problems, []);
    });
  });
});
