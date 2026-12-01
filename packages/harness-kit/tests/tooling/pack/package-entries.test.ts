import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, Record, Schema, String } from 'effect';

import { PACKAGE_ENTRIES } from '#tooling/pack/package-entries.ts';

/**
 * The package root, three folders above this file's folder.
 */
const PACKAGE_ROOT = ['..', '..', '..'];

/**
 * The entry of the core library, published as the package itself.
 */
const CORE_ENTRY = 'harness-kit';

/**
 * The parts of a `package.json` the entries and the dependencies are checked against.
 */
const PackageManifestSchema = Schema.Struct({
  bin: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  dependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  exports: Schema.optionalKey(
    Schema.Record(
      Schema.String,
      Schema.Struct({
        default: Schema.String,
        types: Schema.String,
      }),
    ),
  ),
  name: Schema.String,
});

/**
 * Reads this package's `package.json`.
 */
const decodePackageManifest = Schema.decodeEffect(Schema.fromJsonString(PackageManifestSchema));

/**
 * Reads the name of the package of a `package.json`.
 */
const decodePackageName = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      name: Schema.String,
    }),
  ),
);

/**
 * The text of the `package.json` of the package at the given folder.
 */
const manifestTextAt = Effect.fn('manifestTextAt')(function* (directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(directory, 'package.json'));
});

/**
 * The names of the repository's apps, which a package that is to move out of the repository may not depend on.
 */
const appNames = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const apps = path.join(import.meta.dirname, ...PACKAGE_ROOT, '..', '..', 'apps');
  const folders = yield* fileSystem.readDirectory(apps);

  const manifests = yield* Effect.forEach(
    folders,
    (folder) => {
      return Effect.flatMap(manifestTextAt(path.join(apps, folder)), decodePackageName);
    },
    {
      concurrency: 1,
    },
  );

  return Array.map(manifests, (manifest) => {
    return manifest.name;
  });
});

/**
 * This package's manifest.
 */
const packageManifest = Effect.gen(function* () {
  const path = yield* Path.Path;

  return yield* Effect.flatMap(manifestTextAt(path.join(import.meta.dirname, ...PACKAGE_ROOT)), decodePackageManifest);
});

/**
 * The `dist/` file `vp pack` writes for the entry of the given name.
 */
const bundled = (name: string) => {
  return `./dist/${name}.mjs`;
};

/**
 * The subpath the entry of the given name is published at: the core library at the package's root, every other entry
 * under its name.
 */
const subpathOf = (name: string) => {
  if (name === CORE_ENTRY) {
    return '.';
  }

  return `./${name}`;
};

layer(NodeServices.layer)('Package entries', (it) => {
  it.effect('run the bin from its bundled entry, through the committed stand-in npm links before the build', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const manifest = yield* packageManifest;
      const standIn = yield* fileSystem.readFileString(path.join(import.meta.dirname, ...PACKAGE_ROOT, 'bin', 'harness-kit.mjs'));

      assert.deepStrictEqual(manifest.bin, {
        'harness-kit': './bin/harness-kit.mjs',
      });
      assert.include(standIn, `new URL('.${bundled('cli')}', import.meta.url)`);
    });
  });

  it.effect('publish every other entry as a subpath export, typed by its source and run from its bundle', () => {
    return Effect.gen(function* () {
      const manifest = yield* packageManifest;

      const published = Record.map(manifest.exports ?? {}, (target) => {
        return [target.types, target.default];
      });

      const expected = Record.mapEntries(Record.remove(PACKAGE_ENTRIES, 'cli'), (source, name) => {
        return [subpathOf(name), [`./${source}`, bundled(name)]];
      });

      assert.deepStrictEqual(published, expected);
    });
  });

  it.effect('bundle no app of the repository, so the package can move out of it', () => {
    return Effect.gen(function* () {
      const manifest = yield* packageManifest;
      const apps = yield* appNames;

      const appDependencies = Array.filter(Record.keys(manifest.dependencies ?? {}), (name) => {
        return Array.contains(apps, name);
      });

      assert.isTrue(Array.some(apps, String.startsWith('@studio/')));
      assert.deepStrictEqual(appDependencies, []);
    });
  });
});
