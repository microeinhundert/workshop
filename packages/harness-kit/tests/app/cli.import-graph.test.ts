import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, HashSet, Path, pipe, type PlatformError, String } from 'effect';

/**
 * A static import of another module of the bundle (`from"./x.mjs"`, `import"./x.mjs"`), as `vp pack` writes it; a
 * dynamic `import(…)` is left out, since it loads only when it runs.
 */
const STATIC_IMPORT = /(?:from|import)\s*["']\.\/([^"']+\.mjs)["']/gu;

/**
 * A dynamic import of another module of the bundle (`` import(`./x.mjs`) ``): the bin's entry loads its program so, once
 * it has turned on the compile cache.
 */
const DYNAMIC_IMPORT = /import\(\s*["'`]\.\/([^"'`]+\.mjs)["'`]\s*\)/gu;

/**
 * Text only the command line's modules hold: the descriptions of the root command and of its `hook` subcommand.
 */
const COMMAND_LINE_TEXTS = ['Agent-harness guardrails for Claude Code', 'Answer a Claude Code hook: read the payload'];

/**
 * The bundle's files a pattern names in the given text.
 */
const importedFiles = (text: string, pattern: RegExp) => {
  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.map((match) => {
      return match[1] ?? '';
    }),
  );
};

/**
 * The folder `npm run build` writes the bundle to, from this file's folder.
 */
const bundleFolder = Effect.gen(function* () {
  const path = yield* Path.Path;

  return path.join(import.meta.dirname, '..', '..', 'dist');
});

/**
 * The text of a file of the bundle.
 */
const bundleFile = Effect.fn('bundleFile')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dist = yield* bundleFolder;

  return yield* fileSystem.readFileString(path.join(dist, file));
});

/**
 * The files already seen with the given file of the bundle and every file it imports statically.
 */
const withStaticImports = Effect.fn('withStaticImports')(function* (seen: HashSet.HashSet<string>, file: string): Effect.fn.Return<HashSet.HashSet<string>, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  if (HashSet.has(seen, file)) {
    return seen;
  }

  const text = yield* bundleFile(file);

  return yield* Effect.reduce(
    importedFiles(text, STATIC_IMPORT),
    () => {
      return HashSet.add(seen, file);
    },
    (visited, next) => {
      return withStaticImports(visited, next);
    },
  );
});

/**
 * The command line's texts the given files of the bundle hold.
 */
const commandLineTexts = Effect.fn('commandLineTexts')(function* (files: Iterable<string>) {
  const contents = yield* Effect.forEach(files, bundleFile, {
    concurrency: 1,
  });

  return Array.filter(COMMAND_LINE_TEXTS, (marker) => {
    return Array.some(contents, String.includes(marker));
  });
});

layer(NodeServices.layer)('Bundled bin import graph', (it) => {
  it.effect('loads a hook call without the command line, whose chunks load only for another command', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const dist = yield* bundleFolder;
      const bin = yield* bundleFile('cli.mjs');
      const bundle = yield* fileSystem.readDirectory(dist);

      const hookFiles = yield* Effect.reduce(['cli.mjs', ...importedFiles(bin, DYNAMIC_IMPORT)], HashSet.empty<string>, withStaticImports);
      const hookTexts = yield* commandLineTexts(hookFiles);
      const bundleTexts = yield* commandLineTexts(Array.filter(bundle, String.endsWith('.mjs')));

      assert.deepStrictEqual([hookTexts, bundleTexts], [[], COMMAND_LINE_TEXTS]);
    });
  });
});
