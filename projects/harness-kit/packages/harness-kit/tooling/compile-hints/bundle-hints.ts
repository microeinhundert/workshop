import { Array, Effect, FileSystem, HashSet, Path, pipe, Record, String } from 'effect';
import { Url } from 'effect/http';

import type { FunctionRange } from './chunk-syntax.ts';
import { withCompileHints } from './compile-hints.ts';
import type { DeclarationPlacement } from './hoisted-declarations.ts';
import { chunksInImportCycles, staticImports } from './import-cycles.ts';

/**
 * The functions that ran in each chunk of a bundle, by the chunk's key: its `file:` URL relative to the bundle's folder,
 * as `executedFunctions` reads it from Node's coverage (forward slashes, percent-encoded).
 */
export type ExecutedChunks = { readonly [Key in string]: readonly FunctionRange[] };

/**
 * A bundle's folder: its path and its `file:` URL, ending in a slash, against which the chunks' keys resolve.
 */
interface Bundle {
  readonly folder: string;
  readonly url: string;
}

/**
 * A chunk of the bundle to hint: its key, the functions that ran in it and where its declarations go.
 */
interface HintedChunk {
  readonly executed: readonly FunctionRange[];
  readonly key: string;
  readonly placement: DeclarationPlacement;
}

/**
 * The key of the chunk at the given path in the bundle's folder, written as the platform writes paths.
 */
const chunkKey = Effect.fn('chunkKey')(function* (bundle: Bundle, file: string) {
  const path = yield* Path.Path;
  const url = yield* path.toFileUrl(path.join(bundle.folder, file));

  return pipe(url.href, String.slice(bundle.url.length));
});

/**
 * The path of the chunk with the given key.
 */
const chunkPath = Effect.fn('chunkPath')(function* (bundle: Bundle, key: string) {
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(key, bundle.url));

  return yield* path.fromFileUrl(url);
});

/**
 * Rewrites a chunk of the bundle with the compile hints for the functions that ran in it, and gives how many characters
 * the hints added.
 */
const hintChunk = Effect.fn('hintChunk')(function* (bundle: Bundle, { executed, key, placement }: HintedChunk) {
  const fileSystem = yield* FileSystem.FileSystem;
  const chunk = yield* chunkPath(bundle, key);
  const source = yield* fileSystem.readFileString(chunk);
  const hinted = withCompileHints(source, executed, placement);

  if (hinted !== source) {
    yield* fileSystem.writeFileString(chunk, hinted);
  }

  return hinted.length - source.length;
});

/**
 * The static imports of the chunk at the given path in the bundle's folder, by its key.
 */
const chunkImports = Effect.fn('chunkImports')(function* (bundle: Bundle, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const key = yield* chunkKey(bundle, file);
  const source = yield* fileSystem.readFileString(path.join(bundle.folder, file));
  const entry: readonly [string, readonly string[]] = [key, staticImports(key, source)];

  return entry;
});

/**
 * The keys of the chunks of the bundle that are part of a static import cycle.
 */
const cyclicChunks = Effect.fn('cyclicChunks')(function* (bundle: Bundle) {
  const fileSystem = yield* FileSystem.FileSystem;

  const files = yield* fileSystem.readDirectory(bundle.folder, {
    recursive: true,
  });

  const imports = yield* Effect.forEach(
    Array.filter(files, String.endsWith('.mjs')),
    (file) => {
      return chunkImports(bundle, file);
    },
    {
      concurrency: 'unbounded',
    },
  );

  return chunksInImportCycles(Record.fromEntries(imports));
});

/**
 * Rewrites every chunk of the bundle in the given folder in which functions ran with its compile hints
 * (`withCompileHints`), keeping the declarations of a chunk of a static import cycle where they are, and gives how many
 * characters each chunk grew by.
 */
export const hintBundle = Effect.fn('hintBundle')(function* (folder: string, executed: ExecutedChunks) {
  const path = yield* Path.Path;
  const url = yield* path.toFileUrl(folder);

  const bundle: Bundle = {
    folder,
    url: `${url.href}/`,
  };

  const cyclic = yield* cyclicChunks(bundle);

  return yield* Effect.forEach(
    Record.toEntries(executed),
    ([key, functions]) => {
      return hintChunk(bundle, {
        executed: functions,
        key,
        placement: HashSet.has(cyclic, key) ? 'keep' : 'hoist',
      });
    },
    {
      concurrency: 'unbounded',
    },
  );
});
