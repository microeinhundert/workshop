import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, Predicate, Record, Schema, Tuple } from 'effect';

import { kitBundledSources, OWN_SOURCES } from '#tooling/pack/bundle-config.ts';

/**
 * What the check reads of a manifest: its name and what its root export names, a file or conditions that each name one.
 */
const ManifestSchema = Schema.Struct({
  exports: Schema.Struct({
    '.': Schema.Union([
      Schema.String,
      Schema.Struct({
        default: Schema.String,
      }),
    ]),
  }),
  name: Schema.String,
});

/**
 * The `paths` of the declarations' tsconfig.
 */
const TsconfigSchema = Schema.Struct({
  compilerOptions: Schema.Struct({
    paths: Schema.Record(Schema.String, Schema.Array(Schema.String)),
  }),
});

/**
 * Decodes the text of a manifest.
 */
const decodeManifest = Schema.decodeEffect(Schema.fromJsonString(ManifestSchema));

/**
 * Decodes the text of the declarations' tsconfig.
 */
const decodeTsconfig = Schema.decodeEffect(Schema.fromJsonString(TsconfigSchema));

layer(NodeServices.layer)('The declarations of the bundled workspace packages', (it) => {
  it.effect('are reached through `paths` of tsconfig.declarations.json, since the declaration build finds no file for a package whose export names conditions (`tsgo did not generate dts file`) when a public type imports it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const packageRoot = path.join(import.meta.dirname, '..', '..');
      const tsconfigText = yield* fileSystem.readFileString(path.join(packageRoot, 'tsconfig.declarations.json'));
      const tsconfig = yield* decodeTsconfig(tsconfigText);
      const sources = yield* kitBundledSources(packageRoot);

      const manifests = yield* Effect.forEach(
        Array.drop(sources, OWN_SOURCES.length),
        (source) => {
          const folder = path.join(packageRoot, source, '..');

          return Effect.map(fileSystem.readFileString(path.join(folder, 'package.json')), (text) => {
            return Tuple.make(folder, text);
          });
        },
        {
          concurrency: 1,
        },
      );

      const mapped = yield* Effect.forEach(
        manifests,
        ([folder, text]) => {
          return Effect.map(decodeManifest(text), (manifest) => {
            const root = manifest.exports['.'];
            const entry = Predicate.isString(root) ? root : root.default;

            return Tuple.make(manifest.name, Tuple.make(path.relative(packageRoot, path.join(folder, entry))));
          });
        },
        {
          concurrency: 1,
        },
      );

      const names = Array.map(mapped, Tuple.get(0));

      const declared = Record.filter(tsconfig.compilerOptions.paths, (_, name) => {
        return Array.contains(names, name);
      });

      assert.deepStrictEqual(Record.fromEntries(mapped), declared);
    });
  });
});
