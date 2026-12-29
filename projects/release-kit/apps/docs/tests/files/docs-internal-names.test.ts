import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { internalMentionsIn, versionMentionsIn } from '@microeinhundert/docs/testing';
import { Effect, Path } from 'effect';

import { PROFILE } from '#src/shared/model/profile.ts';

layer(NodeServices.layer)('The docs as they are written', (it) => {
  it.effect("name no package of the monorepo but release-kit's own, and no path into the monorepo, in a page, an example or a generated page", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const app = path.resolve(import.meta.dirname, '..', '..');

      const problems = yield* internalMentionsIn('@microeinhundert/release-kit', [path.join(app, 'content'), path.join(app, 'examples')]);

      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect('install exactly the version of release-kit they describe, and run no other, in a page, an example, the landing page or the README', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const app = path.resolve(import.meta.dirname, '..', '..');
      const readme = path.resolve(app, '..', '..', 'packages', 'release-kit', 'README.md');

      // The files the package's `version` script stamps (`stamp-version` in this app's manifest).
      const problems = yield* versionMentionsIn(PROFILE, [path.join(app, 'content'), path.join(app, 'examples'), path.join(app, 'src'), readme]);

      assert.deepStrictEqual(problems, []);
    });
  });
});
