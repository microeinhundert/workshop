import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Function, HashSet, Option, Path, pipe, Result, String } from 'effect';
import type { PlatformError } from 'effect/PlatformError';

/**
 * A module the main entry reaches, with the specifiers it imports.
 */
interface Reached {
  readonly augments: boolean;
  readonly file: string;
  readonly specifiers: readonly string[];
}

/**
 * The specifiers of a module's static imports and re-exports.
 */
const IMPORT_SPECIFIER = /(?:from|import)\s+'([^']+)'/gu;

/**
 * A declaration that changes a type outside the module, which a browser program loading the entry would inherit.
 */
const AUGMENTATION = /^declare (?:module|global)\b/mu;

/**
 * Imports a program running in a real browser cannot load.
 */
const NODE_ONLY = ['node:zlib', 'playwright', '@axe-core/playwright', '@effect/ui', '@effect/ui-kit'];

/**
 * The prefix of the package's own subpath imports of its source.
 */
const SOURCE_IMPORT = '#src/';

/**
 * The module file a package-internal specifier names, or none for a package import.
 */
const localFile = (path: Path.Path, from: string, specifier: string): Option.Option<string> => {
  if (String.startsWith(specifier, SOURCE_IMPORT)) {
    return Option.some(path.resolve('src', pipe(specifier, String.slice(SOURCE_IMPORT.length))));
  }

  if (String.startsWith(specifier, '.')) {
    return Option.some(path.resolve(path.dirname(from), specifier));
  }

  return Option.none();
};

/**
 * The modules a walk has still to read, the ones it has met and the ones it has read.
 */
interface Walk {
  readonly pending: readonly string[];
  readonly reached: readonly Reached[];
  readonly seen: HashSet.HashSet<string>;
}

/**
 * Reads the pending modules one by one, queueing each import not met before, so every module is read once.
 */
const walk = Effect.fnUntraced(function* ({ pending, reached, seen }: Walk): Effect.fn.Return<readonly Reached[], PlatformError, FileSystem.FileSystem | Path.Path> {
  if (!Array.isReadonlyArrayNonEmpty(pending)) {
    return reached;
  }

  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const file = Array.headNonEmpty(pending);
  const source = yield* fileSystem.readFileString(file);

  const specifiers = pipe(
    source,
    String.matchAll(IMPORT_SPECIFIER),
    Array.fromIterable,
    Array.map((match) => {
      return match[1] ?? '';
    }),
  );

  const next = pipe(
    specifiers,
    Array.flatMap((specifier) => {
      return Option.toArray(localFile(path, file, specifier));
    }),
    Array.dedupe,
    Array.filter((child) => {
      return !HashSet.has(seen, child);
    }),
  );

  return yield* walk({
    pending: Array.appendAll(Array.tailNonEmpty(pending), next),
    reached: Array.append(reached, {
      augments: AUGMENTATION.test(source),
      file,
      specifiers,
    }),
    seen: HashSet.union(seen, HashSet.fromIterable(next)),
  });
});

/**
 * Every module the entry reaches through its package-internal imports.
 */
const reachedFrom = Effect.fn('reachedFrom')(function* (entry: string) {
  const path = yield* Path.Path;

  const start = path.resolve(entry);

  return yield* walk({
    pending: [start],
    reached: [],
    seen: HashSet.make(start),
  });
});

/**
 * What one reached module imports that a browser cannot load.
 */
const nodeOnlyImports = ({ file, specifiers }: Reached): readonly string[] => {
  return Array.filterMap(specifiers, (specifier) => {
    return pipe(
      specifier,
      Result.liftPredicate((candidate) => {
        return Array.contains(NODE_ONLY, candidate);
      }, Function.constVoid),
      Result.map((candidate) => {
        return `${file} imports ${candidate}`;
      }),
    );
  });
};

/**
 * The module's file when it augments a type outside itself.
 */
const augmentingFile = ({ augments, file }: Reached): readonly string[] => {
  if (augments) {
    return [file];
  }

  return [];
};

layer(NodeServices.layer)('The main entry', (it) => {
  it.effect('reaches no module a browser cannot load and no global type augmentation', () => {
    return Effect.gen(function* () {
      const reached = yield* reachedFrom('src/app/test-kit.ts');

      assert.isAbove(reached.length, 10);
      assert.deepStrictEqual(Array.flatMap(reached, nodeOnlyImports), []);
      assert.deepStrictEqual(Array.flatMap(reached, augmentingFile), []);
    });
  });
});
