import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Console, Effect, FileSystem, HashSet, Number, Order, Path, pipe, type PlatformError, Predicate, Result, String } from 'effect';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';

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
 * A text only the shell parser holds: one of its refusals.
 */
const SHELL_PARSER_TEXT = 'The command is nested too deeply to parse.';

/**
 * What a hook call never loads, each by a text only its modules hold: the command line (the descriptions of the root
 * command and of its `hook` subcommand), `effect/cli`'s command parser (its type id; `CliError` alone is allowed, the
 * failures annotate their user message with it), `effect/http`'s client, the kit's GitHub and Jira adapters, the shell
 * parser, which a Bash call loads with the rule or the kit's Policy that reads its command, the package-manager
 * detection (its span), which the rules and commands that ask for it load, and Node's process spawner and terminal (their
 * imports of `node:child_process` and `node:readline`), which the first spawn and the command line load
 * (`src/app/cli/bin-platform.ts`).
 */
const EXCLUDED_TEXTS = [
  'Agent-harness guardrails for Claude Code',
  'Answer a Claude Code hook: read the payload',
  '~effect/cli/Command',
  '~effect/http/HttpClient',
  'makeGitHubForge',
  'gh issue create',
  '/rest/api/',
  SHELL_PARSER_TEXT,
  'detectPackageManager',
  'from"node:child_process"',
  'from"node:readline"',
];

/**
 * The most bytes the bundle's files a hook call loads may hold together. Node reads and deserializes every one of them
 * on every hook, so the figure follows the startup cost; it sits a few percent above the current size, so a change
 * that grows the hook path notably fails here and is measured before the budget is raised (docs/bin.md, "A hook call loads
 * only what answering it needs"). Last raised from 925 000 for the descriptions and examples of the options and protocol
 * Schemas (879 516 to 925 096 bytes, a warm `PreToolUse` 3 ms of CPU slower by median, within the runs' spread).
 */
const HOOK_PATH_BUDGET = 970_000;

/**
 * The most files of the bundle a hook call may load. Node resolves, links and evaluates each one on every hook, so a
 * module split out of a chunk the hook path already loads costs more in its import and export lists than the code it
 * moves: a built-in whose descriptor and rule share a module that rolldown cannot merge back (docs/bin.md, "A hook call
 * loads only what answering it needs") fails here.
 */
const HOOK_PATH_FILES = 25;

/**
 * How many of the largest files of the hook path the suite names when it reports the hook path's size.
 */
const REPORTED_FILES = 5;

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
 * The files the bin loads for a hook call: its entry, the program the entry loads, and what they import statically.
 */
const hookPathFiles = Effect.gen(function* () {
  const bin = yield* bundleFile('cli.mjs');
  const files = yield* Effect.reduce(['cli.mjs', ...importedFiles(bin, DYNAMIC_IMPORT)], HashSet.empty<string>, withStaticImports);

  return Array.fromIterable(files);
});

/**
 * The texts of the files the bin loads for a hook call.
 */
const hookPathTexts = Effect.flatMap(hookPathFiles, bundleTexts);

/**
 * The size in bytes of a text as its file holds it.
 */
const byteSize = (text: string) => {
  return UTF8.encode(text).length;
};

/**
 * The files of the hook path with their sizes, the largest first, as the suite reports them.
 */
const hookPathSizes = Effect.gen(function* () {
  const files = yield* hookPathFiles;
  const texts = yield* bundleTexts(files);

  const sizes = Array.zipWith(files, texts, (file, text) => {
    return {
      bytes: byteSize(text),
      file,
    };
  });

  return Array.sortWith(
    sizes,
    ({ bytes }) => {
      return bytes;
    },
    Order.flip(Number.Order),
  );
});

/**
 * Whether a file of the bundle is the chunk `vp pack` writes a built-in's rule module (`<constructor name>-rule.ts`)
 * to: `<constructor name>-rule-<hash>.mjs`.
 */
const isRuleChunk = (constructorName: string) => {
  return Predicate.and(String.startsWith(`${constructorName}-rule-`), String.endsWith('.mjs'));
};

// The live console, so the suite's report reaches the reporter.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Bundled bin import graph', (it) => {
  it.effect("imports nothing statically from the bin's entry, so an old Node runs its environment check before it parses the rest", () => {
    return Effect.gen(function* () {
      const bin = yield* bundleFile('cli.mjs');

      assert.deepStrictEqual([importedFiles(bin, STATIC_IMPORT), pipe(bin, String.includes('from"node:'))], [[], false]);
    });
  });

  it.effect("loads a hook call without the command line, effect/cli, effect/http, the adapters, the shell parser, the package-manager detection or Node's process spawner and terminal, which the bundle still holds", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const dist = yield* bundleFolder;
      const bundle = yield* fileSystem.readDirectory(dist);

      const hookTexts = yield* hookPathTexts;
      const allTexts = yield* bundleTexts(Array.filter(bundle, String.endsWith('.mjs')));

      assert.deepStrictEqual([excludedTexts(hookTexts), excludedTexts(allTexts)], [[], EXCLUDED_TEXTS]);
    });
  });

  it.effect(`loads at most ${HOOK_PATH_BUDGET} bytes in at most ${HOOK_PATH_FILES} files of the bundle for a hook call, and reports them`, () => {
    return Effect.gen(function* () {
      const sizes = yield* hookPathSizes;

      const bytes = Number.sumAll(
        Array.map(sizes, (size) => {
          return size.bytes;
        }),
      );

      const largest = Array.map(Array.take(sizes, REPORTED_FILES), ({ bytes: fileBytes, file }) => {
        return `${file} ${fileBytes}`;
      });

      const measured = `hook path: ${bytes} bytes in ${sizes.length} files (budget ${HOOK_PATH_BUDGET} bytes, ${HOOK_PATH_FILES} files); largest: ${Array.join(largest, ', ')}`;

      // A chunk split off a module the hook path shares with a rule is named after that module, so the full list shows it.
      const files = Array.map(sizes, ({ file }) => {
        return file;
      });

      // Printed on every run, so a passing run can be compared with a failing one.
      yield* Console.log(measured);
      assert.isAtMost(bytes, HOOK_PATH_BUDGET, measured);
      assert.isAtMost(sizes.length, HOOK_PATH_FILES, `${measured}; every file: ${Array.join(Array.sort(files, Order.String), ', ')}`);
    });
  });

  it.effect("loads no built-in's rule for a hook call, only through a dynamic import once a call needs it", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const dist = yield* bundleFolder;
      const bundle = yield* fileSystem.readDirectory(dist);
      const hookFiles = yield* hookPathFiles;
      const hookTexts = yield* bundleTexts(hookFiles);

      const loadedOnDemand = Array.flatMap(hookTexts, (text) => {
        return importedFiles(text, DYNAMIC_IMPORT);
      });

      const misplaced = Array.filterMap(BUILT_IN_CONSTRUCTORS, ({ name }) => {
        const chunks = Array.filter(bundle, isRuleChunk(name));

        const onDemand = Array.every(chunks, (chunk) => {
          return Array.contains(loadedOnDemand, chunk) && !Array.contains(hookFiles, chunk);
        });

        if (chunks.length === 1 && onDemand) {
          return Result.failVoid;
        }

        return Result.succeed(`${name}: ${Array.join(chunks, ', ') || 'no rule chunk'}`);
      });

      assert.deepStrictEqual(misplaced, []);
    });
  });

  it.effect('keeps the shell parser in one chunk of its own, shell-syntax-<hash>.mjs, which a Bash call loads as one file', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const dist = yield* bundleFolder;
      const files = yield* fileSystem.readDirectory(dist);
      const bundle = Array.filter(files, String.endsWith('.mjs'));
      const texts = yield* bundleTexts(bundle);

      const parserChunks = Array.filterMap(Array.zip(bundle, texts), ([file, text]) => {
        if (!pipe(text, String.includes(SHELL_PARSER_TEXT))) {
          return Result.failVoid;
        }

        return Result.succeed(file);
      });

      assert.deepStrictEqual(Array.map(parserChunks, String.replace(/-[\w-]{8}\.mjs$/u, '')), ['shell-syntax']);
    });
  });
});
