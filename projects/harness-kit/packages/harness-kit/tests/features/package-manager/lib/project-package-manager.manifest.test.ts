import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Layer, Path, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';

/**
 * The name of the package manager detected for the folder.
 */
const detectedIn = (folder: string) => {
  return Effect.map(projectPackageManager(folder), (manager) => {
    return manager.name;
  });
};

/**
 * A warning line of the structured test logger, with the file and the failure it annotates.
 */
const ManifestLog = Schema.Struct({
  annotations: Schema.Struct({
    file: Schema.String,
    problem: Schema.String,
  }),
  message: Schema.String,
});

/**
 * Decodes the lines the structured test logger printed.
 */
const decodeManifestLogs = Schema.decodeUnknownEffect(Schema.Array(ManifestLog));

// A test console per case, so each reads only what its own run printed.
layer(Layer.merge(NodeServices.layer, structuredLogs), {
  buildPerTest: true,
})('projectPackageManager on a package.json that cannot be read', (it) => {
  it.effect('goes on to the lockfile and logs package_manifest_unreadable where the package.json is a folder', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'package.json/not-a-file.json': {},
        'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
      });

      const name = yield* detectedIn(root);
      const lines = yield* Effect.flatMap(TestConsole.logLines, decodeManifestLogs);

      assert.strictEqual(name, 'pnpm');

      assert.deepStrictEqual(
        Array.map(lines, ({ annotations, message }) => {
          return [message, annotations.file];
        }),
        [['package_manifest_unreadable', path.join(root, 'package.json')]],
      );
    });
  });

  it.effect('goes on to the lockfile and logs package_manifest_unreadable where the package.json is no JSON', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'package.json': 'not json',
        'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
      });

      const name = yield* detectedIn(root);
      const lines = yield* Effect.flatMap(TestConsole.logLines, decodeManifestLogs);

      assert.strictEqual(name, 'pnpm');
      assert.deepStrictEqual(
        Array.map(lines, ({ message }) => {
          return message;
        }),
        ['package_manifest_unreadable'],
      );
    });
  });

  it.effect('logs nothing where a folder has no package.json, as every folder on the way up may', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
      });

      const name = yield* detectedIn(root);
      const lines = yield* TestConsole.logLines;

      assert.deepStrictEqual([name, lines], ['pnpm', []]);
    });
  });
});
