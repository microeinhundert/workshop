import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { internalMentionsIn } from '@microeinhundert/docs/tests/helpers/internal-names.ts';
import { Effect, Path } from 'effect';

layer(NodeServices.layer)('The docs as they are written', (it) => {
  it.effect("name no package of the monorepo but workspace-checks' own, and no path into the monorepo, in a page, an example or a generated page", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const app = path.resolve(import.meta.dirname, '..', '..');

      const problems = yield* internalMentionsIn('@microeinhundert/workspace-checks', [path.join(app, 'content'), path.join(app, 'examples')]);

      assert.deepStrictEqual(problems, []);
    });
  });
});
