import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, HashSet, Number, Path, pipe, type PlatformError, String } from 'effect';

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
 * What a hook call never loads, each by a text only its modules hold: the command line (the descriptions of the root
 * command and of its `hook` subcommand), `effect/cli`'s command parser (its type id; `CliError` alone is allowed, the
 * failures annotate their user message with it), `effect/http`'s client, and the kit's GitHub and Jira adapters.
 */
const EXCLUDED_TEXTS = ['Agent-harness guardrails for Claude Code', 'Answer a Claude Code hook: read the payload', '~effect/cli/Command', '~effect/http/HttpClient', 'makeGitHubForge', 'gh issue create', '/rest/api/'];

/**
 * The most bytes the bundle's files a hook call loads may hold together. Node reads and deserializes every one of them
 * on every hook, so the figure follows the startup cost; it sits a few percent above the current size, so a change
 * that grows the hook path notably fails here and is measured before the budget is raised (README, "A hook call loads
 * only what answering it needs"). Raised from 925 000 when the `rules` and `toolchain` constructors joined the
 * built-in ones (#659): 924 554 bytes without them, 935 085 with them, and the warm startup test still within its
 * 200 ms.
 */
const HOOK_PATH_BUDGET = 960_000;

/**
 * Encodes text as the bytes of its file.
 */
const UTF8 = new TextEncoder();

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
 * The texts of the given files of the bundle.
 */
const bundleTexts = (files: Iterable<string>) => {
  return Effect.forEach(files, bundleFile, {
    concurrency: 1,
  });
};

/**
 * The excluded texts the given texts hold.
 */
const excludedTexts = (texts: readonly string[]) => {
  return Array.filter(EXCLUDED_TEXTS, (marker) => {
    return Array.some(texts, String.includes(marker));
  });
};

/**
 * The texts of the files the bin loads for a hook call: its entry, the program the entry loads, and what they import
 * statically.
 */
const hookPathTexts = Effect.gen(function* () {
  const bin = yield* bundleFile('cli.mjs');
  const files = yield* Effect.reduce(['cli.mjs', ...importedFiles(bin, DYNAMIC_IMPORT)], HashSet.empty<string>, withStaticImports);

  return yield* bundleTexts(files);
});

layer(NodeServices.layer)('Bundled bin import graph', (it) => {
  it.effect('loads a hook call without the command line, effect/cli, effect/http or the adapters, which the bundle still holds', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const dist = yield* bundleFolder;
      const bundle = yield* fileSystem.readDirectory(dist);

      const hookTexts = yield* hookPathTexts;
      const allTexts = yield* bundleTexts(Array.filter(bundle, String.endsWith('.mjs')));

      assert.deepStrictEqual([excludedTexts(hookTexts), excludedTexts(allTexts)], [[], EXCLUDED_TEXTS]);
    });
  });

  it.effect(`loads at most ${HOOK_PATH_BUDGET} bytes of the bundle for a hook call`, () => {
    return Effect.gen(function* () {
      const hookTexts = yield* hookPathTexts;

      const bytes = Number.sumAll(
        Array.map(hookTexts, (text) => {
          return UTF8.encode(text).length;
        }),
      );

      assert.isAtMost(bytes, HOOK_PATH_BUDGET);
    });
  });
});
