import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceFolderList } from '@microeinhundert/oxlint-config/workspace-folders';
import { Array, Effect, FileSystem, Path, pipe, Record, Schema, String } from 'effect';

import { repositoryPath } from '#tests/helpers/repository-files.ts';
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
  bugs: Schema.optionalKey(
    Schema.Struct({
      url: Schema.String,
    }),
  ),
  dependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  devDependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  exports: Schema.optionalKey(
    Schema.Record(
      Schema.String,
      Schema.Struct({
        default: Schema.String,
        types: Schema.String,
      }),
    ),
  ),
  files: Schema.String.pipe(Schema.Array, Schema.optionalKey),
  homepage: Schema.optionalKey(Schema.String),
  license: Schema.optionalKey(Schema.String),
  name: Schema.String,
  private: Schema.optionalKey(Schema.Boolean),
  publishConfig: Schema.optionalKey(
    Schema.Struct({
      access: Schema.optionalKey(Schema.String),
      provenance: Schema.optionalKey(Schema.Boolean),
      registry: Schema.String,
    }),
  ),
  repository: Schema.optionalKey(
    Schema.Struct({
      directory: Schema.String,
      type: Schema.optionalKey(Schema.String),
      url: Schema.String,
    }),
  ),
  version: Schema.optionalKey(Schema.String),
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
 * A workspace folder that holds an app: one in `apps/`, shared or of a project.
 */
const APP_FOLDER = /(?:^|\/)apps\/[^/]+$/u;

/**
 * The names of every workspace package of the repository.
 */
const workspaceNames = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = yield* repositoryPath('.');
  const folders = yield* workspaceFolderList(root);

  const manifests = yield* Effect.forEach(
    folders,
    (folder) => {
      return Effect.flatMap(manifestTextAt(path.join(root, folder)), decodePackageName);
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
 * The names of the repository's apps, which a package that is to move out of the repository may not depend on.
 */
const appNames = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = yield* repositoryPath('.');
  const folders = yield* workspaceFolderList(root);

  const apps = Array.filter(folders, (folder) => {
    return APP_FOLDER.test(folder);
  });

  const manifests = yield* Effect.forEach(
    apps,
    (folder) => {
      return Effect.flatMap(manifestTextAt(path.join(root, folder)), decodePackageName);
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
 * The declarations `vp pack` writes beside the bundle of the entry of the given name.
 */
const declared = (name: string) => {
  return `./dist/${name}.d.mts`;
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
        'harness-kit': 'bin/harness-kit.mjs',
      });
      assert.include(standIn, `new URL('.${bundled('cli')}', import.meta.url)`);
    });
  });

  it.effect('publish every other entry as a subpath export, typed by its bundled declarations and run from its bundle', () => {
    return Effect.gen(function* () {
      const manifest = yield* packageManifest;

      const published = Record.map(manifest.exports ?? {}, (target) => {
        return [target.types, target.default];
      });

      const expected = Record.mapEntries(Record.remove(PACKAGE_ENTRIES, 'cli'), (_, name) => {
        return [subpathOf(name), [declared(name), bundled(name)]];
      });

      assert.deepStrictEqual(published, expected);
    });
  });

  it('build every published entry from a source module named after its subpath, with "/" as "-"', () => {
    const sources = Record.remove(PACKAGE_ENTRIES, 'cli');

    const expected = Record.map(sources, (_, name) => {
      return `src/app/${pipe(name, String.replaceAll('/', '-'))}.ts`;
    });

    assert.deepStrictEqual(sources, expected);
  });

  it.effect('publish publicly to the npm registry under the scope of the repository’s owner, as a manifest with a version', () => {
    return Effect.gen(function* () {
      const manifest = yield* packageManifest;

      assert.deepStrictEqual(
        {
          access: manifest.publishConfig?.access,
          license: manifest.license,
          name: manifest.name,
          private: manifest.private,
          registry: manifest.publishConfig?.registry,
        },
        {
          access: 'public',
          license: 'MIT',
          name: '@microeinhundert/harness-kit',
          private: undefined,
          registry: 'https://registry.npmjs.org/',
        },
      );
      assert.match(manifest.version ?? '', /^\d+\.\d+\.\d+$/u);
    });
  });

  it.effect('link the package on npm to its docs', () => {
    return Effect.gen(function* () {
      const manifest = yield* packageManifest;

      assert.strictEqual(manifest.homepage, 'https://microeinhundert.com/harness-kit/');
    });
  });

  it.effect('name the repository and directory it is published from, which trusted publishing requires and provenance names', () => {
    return Effect.gen(function* () {
      const manifest = yield* packageManifest;

      assert.deepStrictEqual(manifest.repository, {
        directory: 'projects/harness-kit/packages/harness-kit',
        type: 'git',
        url: 'git+https://github.com/microeinhundert/workshop.git',
      });
    });
  });

  it.effect('ship the bundle, the stand-in bin and the changelog, never the source, whose workspace packages the bundle carries instead of depending on them', () => {
    return Effect.gen(function* () {
      const manifest = yield* packageManifest;

      const workspaces = yield* workspaceNames;

      const workspaceDependencies = Array.filter(Record.keys(manifest.dependencies ?? {}), (name) => {
        return Array.contains(workspaces, name);
      });

      assert.deepStrictEqual(manifest.files, ['bin', 'CHANGELOG.md', 'dist']);
      assert.deepStrictEqual(workspaceDependencies, []);
      assert.include(Record.keys(manifest.devDependencies ?? {}), '@microeinhundert/harness-kit-shell-syntax');
    });
  });

  it.effect('bundle no app of the repository, so the package can move out of it', () => {
    return Effect.gen(function* () {
      const manifest = yield* packageManifest;
      const apps = yield* appNames;

      const appDependencies = Array.filter(Record.keys(manifest.dependencies ?? {}), (name) => {
        return Array.contains(apps, name);
      });

      assert.isNotEmpty(apps);
      assert.deepStrictEqual(appDependencies, []);
    });
  });
});
