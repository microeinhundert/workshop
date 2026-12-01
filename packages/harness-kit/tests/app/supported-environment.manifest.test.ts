import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path, Schema } from 'effect';

import { MINIMUM_NODE_MAJOR, SUPPORTED_PLATFORMS } from '#src/app/supported-environment.ts';

/**
 * What the package manifest says about where the kit runs.
 */
const ManifestSchema = Schema.Struct({
  engines: Schema.Struct({
    node: Schema.String,
  }),
  os: Schema.Array(Schema.String),
});

/**
 * Reads the package manifest's JSON.
 */
const decodeManifest = Schema.decodeEffect(Schema.fromJsonString(ManifestSchema));

layer(NodeServices.layer)('Supported environment in the package manifest', (it) => {
  it.effect('states the platforms and Node version the bin checks in os and engines, so an install warns too', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const text = yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', 'package.json'));
      const manifest = yield* decodeManifest(text);

      assert.deepStrictEqual([manifest.engines.node, manifest.os, MINIMUM_NODE_MAJOR, SUPPORTED_PLATFORMS], ['>=26.0.0', ['darwin', 'linux'], 26, ['darwin', 'linux']]);
    });
  });
});
