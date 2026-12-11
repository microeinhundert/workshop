import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CONFIG_FILE_NAMES, ConfigNotFound, configPath, defineConfig, loadConfig, NoOptionsSchema, runChecks, syncBaseline, ViolationSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, Layer, Option, Predicate, Schema } from '@microeinhundert/workspace-checks/effect';
import { NodeServices as ExportedNodeServices } from '@microeinhundert/workspace-checks/effect/platform-node';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';

layer(NodeServices.layer)('The exports of the build', (it) => {
  it('resolve by the package name, each entry from dist/', () => {
    assert.deepStrictEqual(CONFIG_FILE_NAMES, ['workspace-checks.config.ts', 'workspace-checks.config.json']);
    assert.isTrue(Array.every([defineConfig, loadConfig, runChecks, syncBaseline, runCheck], Predicate.isFunction));
    assert.isTrue(Layer.isLayer(ExportedNodeServices.layer));
    assert.isTrue(Schema.isSchema(NoOptionsSchema));
  });

  it('give Effect from ./effect as the copy the bundle is built with', () => {
    assert.strictEqual(Object.getPrototypeOf(ViolationSchema), Object.getPrototypeOf(Schema.Struct({})));
  });

  it.effect('find the configuration as the command line does, failing with the failure the root exports', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'package.json': {
          name: 'root',
          workspaces: [],
        },
      });

      const failure = yield* Effect.flip(
        configPath({
          config: Option.none(),
          root: Option.some(root),
        }),
      );

      assert.instanceOf(failure, ConfigNotFound);
    });
  });
});
