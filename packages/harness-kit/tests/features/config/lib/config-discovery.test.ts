import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Option, Path } from 'effect';

import { configPath } from '#src/features/config/lib/config-discovery.ts';
import { inProject } from '#tests/helpers/config-files.ts';

/**
 * A JSON configuration without Policies.
 */
const JSON_CONFIG = {
  policies: [],
};

/**
 * A TypeScript configuration without Policies.
 */
const TS_CONFIG = 'export default { policies: [] };\n';

/**
 * The configuration path found in the given project, with or without `--config`.
 */
const foundIn = (root: string, flag: Option.Option<string>) => {
  return configPath(flag).pipe(inProject(root));
};

layer(NodeServices.layer)('Config discovery', (it) => {
  it.effect('finds harness.config.json at the repository root', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json': JSON_CONFIG,
      });

      const found = yield* foundIn(root, Option.none());

      assert.strictEqual(found, path.join(root, 'harness.config.json'));
    });
  });

  it.effect('finds harness.config.ts at the repository root', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.ts': TS_CONFIG,
      });

      const found = yield* foundIn(root, Option.none());

      assert.strictEqual(found, path.join(root, 'harness.config.ts'));
    });
  });

  it.effect('takes the configuration --config names before the one at the repository root', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json': JSON_CONFIG,
        'plugin/harness.config.ts': TS_CONFIG,
      });

      const found = yield* foundIn(root, Option.some(path.join(root, 'plugin', 'harness.config.ts')));

      assert.strictEqual(found, path.join(root, 'plugin', 'harness.config.ts'));
    });
  });

  it.effect('reports a --config path that does not exist, naming it as the file to create', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const missing = path.join(root, 'harness.config.ts');

      const failure = yield* foundIn(root, Option.some(missing)).pipe(Effect.flip);

      assert.deepStrictEqual([failure._tag, failure.files], ['ConfigNotFound', [missing]]);
    });
  });

  it.effect('reports a repository root without a configuration, naming both files it looked for', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();

      const failure = yield* foundIn(root, Option.none()).pipe(Effect.flip);

      assert.deepStrictEqual([failure._tag, failure.files], ['ConfigNotFound', [path.join(root, 'harness.config.ts'), path.join(root, 'harness.config.json')]]);
      assert.include(failure.fix, '--config');
    });
  });

  it.effect('refuses a repository root with both a TypeScript and a JSON configuration', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'harness.config.json': JSON_CONFIG,
        'harness.config.ts': TS_CONFIG,
      });

      const failure = yield* foundIn(root, Option.none()).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigInvalid');
    });
  });
});
