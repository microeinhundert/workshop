import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';
import { Url } from 'effect/http';

import { binRepository, packageRoot, runBinFile } from '#tests/helpers/bundled-bin.ts';

/**
 * The folder, below the package that holds the bundle, in which the bin keeps Node's compile cache unless
 * `NODE_COMPILE_CACHE` names another, as path segments.
 */
const BUNDLE_COMPILE_CACHE = ['node_modules', '.cache', 'workspace-checks', 'compile-cache'];

/**
 * The folder Node keeps its compile cache in, inside the temporary folder, where neither the bin nor
 * `NODE_COMPILE_CACHE` names one.
 */
const NODE_DEFAULT_CACHE = 'node-compile-cache';

/**
 * The packages the bundle imports at run time, its dependencies.
 */
const RUNTIME_DEPENDENCIES = ['effect', '@effect/platform-node'];

/**
 * The folder of a package installed in the repository, found from its manifest.
 */
const installedFolder = Effect.fnUntraced(function* (name: string) {
  const path = yield* Path.Path;
  const manifest = yield* Effect.fromResult(Url.fromString(import.meta.resolve(`${name}/package.json`)));
  const manifestPath = yield* path.fromFileUrl(manifest);

  return path.dirname(manifestPath);
});

/**
 * An installed copy of the package in a temporary folder, removed with the scope: its bundle (`dist/`) and links to the
 * dependencies the bundle imports, so that the compile cache the copy keeps lands in the copy's own `node_modules`.
 * Returns the copy's folder and the path of its bundled bin.
 */
const installedCopy = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const source = yield* packageRoot;
  const copy = yield* fileSystem.makeTempDirectoryScoped();

  yield* fileSystem.copy(path.join(source, 'dist'), path.join(copy, 'dist'));

  yield* Effect.forEach(
    RUNTIME_DEPENDENCIES,
    (name) => {
      return Effect.gen(function* () {
        const link = path.join(copy, 'node_modules', name);
        const target = yield* installedFolder(name);

        yield* fileSystem.makeDirectory(path.dirname(link), {
          recursive: true,
        });

        yield* fileSystem.symlink(target, link);
      });
    },
    {
      concurrency: 1,
    },
  );

  return {
    bin: path.join(copy, 'dist', 'cli.mjs'),
    copy,
  };
});

/**
 * Every entry below a folder, none where it does not exist.
 */
const entriesBelow = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  if (!(yield* fileSystem.exists(folder))) {
    return [];
  }

  return yield* fileSystem.readDirectory(folder, {
    recursive: true,
  });
});

layer(NodeServices.layer)('Bundled bin compile cache', (it) => {
  it.effect('keeps its compile cache in node_modules/.cache of the installed package, outside dist, and none in the temporary folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { bin, copy } = yield* installedCopy;
      const temporary = yield* fileSystem.makeTempDirectoryScoped();

      const root = yield* binRepository({
        'workspace-checks.config.json': {
          checks: [],
        },
      });

      const run = yield* runBinFile(
        {
          // `test:coverage` turns the compile cache off for its own process; a person's run has neither variable.
          env: {
            NODE_COMPILE_CACHE: undefined,
            NODE_DISABLE_COMPILE_CACHE: undefined,
            TMPDIR: temporary,
          },
          file: bin,
          nodeOptions: [],
        },
        root,
        ['check'],
      );

      const cached = yield* entriesBelow(path.join(copy, ...BUNDLE_COMPILE_CACHE));
      const temporaryEntries = yield* entriesBelow(temporary);

      assert.deepStrictEqual([run.exitCode, run.stderr], [0, '']);
      assert.isNotEmpty(cached);
      assert.notInclude(temporaryEntries, NODE_DEFAULT_CACHE);
    });
  });
});
