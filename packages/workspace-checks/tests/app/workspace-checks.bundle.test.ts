import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { decodeManifest } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Option, Path, pipe, Record, String } from 'effect';

import { packageRoot } from '#tests/helpers/bundled-bin.ts';

/**
 * A static or dynamic import of a package (`from"x"`, `import"x"`, `import("x")`), as `vp pack` writes it in a bundle
 * and its declarations; a relative import of another file of the build is left out.
 */
const PACKAGE_IMPORT = /(?:(?:from|import)\s*|import\(\s*)["']([^"'./][^"']*)["']/gu;

/**
 * A package a built file imports.
 */
interface BuiltImport {
  readonly file: string;
  readonly from: string;
}

/**
 * The package a specifier imports: its first segment, or its first two when it is scoped.
 */
const packageOf = (specifier: string): string => {
  const segments = pipe(specifier, String.split('/'), Array.take(String.startsWith(specifier, '@') ? 2 : 1));

  return Array.join(segments, '/');
};

/**
 * Whether a file is a module of the build or its declarations.
 */
const isBuiltModule = (file: string): boolean => {
  return String.endsWith(file, '.mjs') || String.endsWith(file, '.d.mts');
};

/**
 * The packages one built file imports.
 */
const fileImports = (file: string, text: string): readonly BuiltImport[] => {
  return pipe(
    text,
    String.matchAll(PACKAGE_IMPORT),
    Array.fromIterable,
    Array.map((match) => {
      return {
        file,
        from: packageOf(match[1] ?? ''),
      };
    }),
  );
};

/**
 * Every package the build's modules and declarations import, Node's builtins left out.
 */
const builtImports = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* packageRoot;
  const dist = path.join(root, 'dist');

  const files = yield* fileSystem.readDirectory(dist, {
    recursive: true,
  });

  const imports = yield* Effect.forEach(
    Array.filter(files, isBuiltModule),
    (file) => {
      return Effect.map(fileSystem.readFileString(path.join(dist, file)), (text) => {
        return fileImports(file, text);
      });
    },
    {
      concurrency: 1,
    },
  );

  return Array.filter(Array.flatten(imports), ({ from }) => {
    return !String.startsWith(from, 'node:');
  });
});

/**
 * This package's manifest.
 */
const manifest = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* packageRoot;
  const text = yield* fileSystem.readFileString(path.join(root, 'package.json'));

  return yield* decodeManifest(text);
});

layer(NodeServices.layer)('The build an install elsewhere would get', (it) => {
  it.effect('imports no package of its own scope, since it bundles every workspace it is built from', () => {
    return Effect.gen(function* () {
      const { name } = yield* manifest;
      const scope = pipe(Option.fromUndefinedOr(name), Option.flatMap(String.match(/^@[^/]+\//u)), Option.flatMap(Array.head));
      const imports = yield* builtImports;

      assert.isTrue(Option.isSome(scope));
      assert.deepStrictEqual(
        Array.filter(imports, ({ from }) => {
          return Option.exists(scope, (prefix) => {
            return String.startsWith(from, prefix);
          });
        }),
        [],
      );
    });
  });

  it.effect('depends at run time on Effect and @effect/platform-node alone, and imports no other package', () => {
    return Effect.gen(function* () {
      const { dependencies = {} } = yield* manifest;
      const imports = yield* builtImports;

      assert.deepStrictEqual(Record.keys(dependencies), ['@effect/platform-node', 'effect']);
      assert.deepStrictEqual(
        Array.filter(imports, ({ from }) => {
          return !Record.has(dependencies, from);
        }),
        [],
      );
    });
  });
});
