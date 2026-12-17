import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { manifestEnvironmentDrift } from '@microeinhundert/kit-foundation';
import { readJson } from '@microeinhundert/test-kit';
import { Effect, Path } from 'effect';

import { SUPPORTED_ENVIRONMENT } from '#src/app/supported-environment.ts';

layer(NodeServices.layer)('The environment the bin of workspace-checks checks', (it) => {
  it.effect("names the platforms and the oldest Node.js the package manifest's os and engines.node name", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const manifest = yield* readJson(path.join(import.meta.dirname, '..', '..'), 'package.json');

      assert.deepStrictEqual(manifestEnvironmentDrift(SUPPORTED_ENVIRONMENT, manifest), []);
    });
  });
});
