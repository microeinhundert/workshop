import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { internalMentionsIn, versionMentionsIn } from '@microeinhundert/docs/testing';
import { Effect, Path } from 'effect';

import { PROFILE } from '#src/shared/model/profile.ts';

layer(NodeServices.layer)('The docs as they are written', (it) => {
  it.effect("name no package of the monorepo but workspace-checks' own, and no path into the monorepo, in a page, an example or a generated page", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const app = path.resolve(import.meta.dirname, '..', '..');

      const problems = yield* internalMentionsIn('@microeinhundert/workspace-checks', [path.join(app, 'content'), path.join(app, 'examples')]);

      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect('install and run no version of workspace-checks other than the one they describe, in a page or an example', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const app = path.resolve(import.meta.dirname, '..', '..');

      const problems = yield* versionMentionsIn(PROFILE, [path.join(app, 'content'), path.join(app, 'examples')]);

      assert.deepStrictEqual(problems, []);
    });
  });
});
