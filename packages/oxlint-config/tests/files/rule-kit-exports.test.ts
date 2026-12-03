import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, pipe, Record, Schema, String } from 'effect';

import { workspaceRoot } from '#src/shared/lib/workspace-root.ts';

/**
 * The `exports` of the kit's manifest.
 */
const Manifest = Schema.Struct({
  exports: Schema.Record(Schema.String, Schema.String),
});

/**
 * Decodes the text of the manifest.
 */
const decodeManifest = Schema.decodeUnknownEffect(Schema.fromJsonString(Manifest));

/**
 * The prefix of the exports that make up the kit a project's rules are built from.
 */
const KIT_PREFIX = './rule-kit/';

/**
 * The import specifiers of the kit's helpers a module holds, by export key (`./rule-kit/scope.ts`).
 */
const KIT_IMPORT = /@microeinhundert\/oxlint-config\/rule-kit\/([^'"]+)['"]/gu;

/**
 * The export keys of the helpers a module imports from the kit.
 */
const importedKeys = (source: string): readonly string[] => {
  return pipe(
    source,
    String.matchAll(KIT_IMPORT),
    Array.fromIterable,
    Array.map((match) => {
      return String.concat(KIT_PREFIX, match[1] ?? '');
    }),
  );
};

/**
 * The `exports` of the kit's `package.json`.
 */
const kitExports = Effect.fn('kitExports')(function* (packageDirectory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(packageDirectory, 'package.json'));
  const manifest = yield* decodeManifest(text);

  return manifest.exports;
});

/**
 * The export keys of the kit's helpers the TypeScript modules of a project's packages import.
 */
const importedByProject = Effect.fn('importedByProject')(function* (root: string, project: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(root, 'projects', project, 'packages');

  const found = yield* fileSystem
    .readDirectory(folder, {
      recursive: true,
    })
    .pipe(
      Effect.catchReason('PlatformError', 'NotFound', () => {
        return Effect.succeed<readonly string[]>([]);
      }),
    );

  const modules = Array.filter(found, (file) => {
    return !pipe(file, String.includes('node_modules')) && pipe(file, String.endsWith('.ts'));
  });

  const sources = yield* Effect.forEach(
    modules,
    (file) => {
      return fileSystem.readFileString(path.join(folder, file));
    },
    {
      concurrency: 8,
    },
  );

  return Array.flatMap(sources, importedKeys);
});

layer(NodeServices.layer)('the rule-kit exports', (it) => {
  it.effect('lists each helper by name, and each one is a file of the kit', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const packageDirectory = path.join(import.meta.dirname, '..', '..');
      const exports = yield* kitExports(packageDirectory);

      const kit = Array.filter(Record.toEntries(exports), ([key]) => {
        return pipe(key, String.startsWith(KIT_PREFIX));
      });

      assert.isTrue(kit.length > 0);

      yield* Effect.forEach(
        kit,
        ([key, target]) => {
          return Effect.gen(function* () {
            const exists = yield* fileSystem.exists(path.join(packageDirectory, target));

            assert.notInclude(key, '*', `${key} exports a pattern, so every file of the kit is public`);
            assert.isTrue(exists, `${key} targets ${target}, which does not exist`);
          });
        },
        {
          concurrency: 1,
        },
      );
    });
  });

  it.effect('has every helper the project rule packages import among its exports', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* workspaceRoot(import.meta.dirname);
      const exports = yield* kitExports(path.join(root, 'packages', 'oxlint-config'));
      const projects = yield* fileSystem.readDirectory(path.join(root, 'projects'));

      const keys = yield* Effect.forEach(
        projects,
        (project) => {
          return importedByProject(root, project);
        },
        {
          concurrency: 1,
        },
      );

      const imported = Array.flatten(keys);

      assert.isTrue(imported.length > 0);

      Array.forEach(imported, (key) => {
        assert.isTrue(Record.has(exports, key), `${key} is imported by a project but not exported`);
      });
    });
  });
});
