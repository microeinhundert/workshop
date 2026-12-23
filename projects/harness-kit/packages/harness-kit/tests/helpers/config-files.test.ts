import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { thrownText } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Path } from 'effect';

import { configProject, rewriteConfig } from '#tests/helpers/config-files.ts';

/**
 * A configuration module with no Policies.
 */
const EMPTY_MODULE = 'export default { policies: [] };\n';

layer(NodeServices.layer)('Configuration files of a test project', (it) => {
  it.effect('replaces a JSON configuration, which every load reads afresh', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* configProject({
        'harness.config.json': {
          policies: [],
        },
      });

      yield* rewriteConfig(root, {
        'harness.config.json': {
          hookBin: 'bin.mjs',
          policies: [],
        },
      });

      const text = yield* fileSystem.readFileString(path.join(root, 'harness.config.json'));

      assert.include(text, '"hookBin": "bin.mjs"');
    });
  });

  it.effect('writes a configuration module the project does not hold yet', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* configProject({});

      yield* rewriteConfig(root, {
        'plugin/harness.config.ts': EMPTY_MODULE,
      });

      const text = yield* fileSystem.readFileString(path.join(root, 'plugin', 'harness.config.ts'));

      assert.strictEqual(text, EMPTY_MODULE);
    });
  });

  it.effect('refuses to replace a configuration module, which a load in the same process would serve from the ES module cache', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': EMPTY_MODULE,
      });

      const defect = yield* rewriteConfig(root, {
        'harness.config.ts': EMPTY_MODULE,
      }).pipe(
        Effect.as('rewritten'),
        Effect.catchDefect((cause) => {
          return Effect.succeed(thrownText(cause));
        }),
      );

      assert.include(defect, 'harness.config.ts is a module, which Node imports once per process');
    });
  });
});
