import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, HashSet, Path, pipe, type PlatformError, Predicate, Result, String } from 'effect';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { BOUNDARY_ADVICE } from '#tooling/pack/shell-syntax-chunk.ts';

/**
 * A static import of another module of the bundle (`from"./x.mjs"`, `import"./x.mjs"`), as `vp pack` writes it; a
 * dynamic `import(…)` is left out, since it loads only when it runs.
 */
const STATIC_IMPORT = /(?:from|import)\s*["']\.\/([^"']+\.mjs)["']/gu;

/**
 * A dynamic import of another module of the bundle (`` import(`./x.mjs`) ``): the bin's entry loads its program so,
 * once it has turned on the compile cache.
 */
const DYNAMIC_IMPORT = /import\(\s*["'`]\.\/([^"'`]+\.mjs)["'`]\s*\)/gu;

/**
 * A text only the shell parser holds: one of its refusals.
 */
const SHELL_PARSER_TEXT = 'The command nests too deeply or grows too long to parse.';

/**
 * What a hook call never loads, each by a text only its modules hold: the command line (the descriptions of the root
 * command and of its `hook` subcommand), `effect/cli`'s command parser (its type id; `CliError` alone is allowed, the
 * failures annotate their user message with it), `effect/http`'s client, the kit's GitHub and Jira adapters, the shell
 * parser, which a Bash call loads with the rule or the kit's Policy that reads its command, the package-manager
 * detection (its span), which the rules and commands that ask for it load, and Node's process spawner and terminal
 * (their imports of `node:child_process` and `node:readline`), which the first spawn and the command line load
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
 * Whether a file of the bundle is the chunk `vp pack` writes a built-in's rule module (`<constructor name>-rule.ts`)
 * to: `<constructor name>-rule-<hash>.mjs`.
 */
const isRuleChunk = (constructorName: string) => {
  return Predicate.and(String.startsWith(`${constructorName}-rule-`), String.endsWith('.mjs'));
};

layer(NodeServices.layer)('Bundled bin import graph', (it) => {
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

      assert.deepStrictEqual(
        [excludedTexts(hookTexts), excludedTexts(allTexts)],
        [[], EXCLUDED_TEXTS],
        `a hook call loads one of the excluded texts; where it is the shell parser's (${SHELL_PARSER_TEXT}), a module on the hook path imports the parser's chunk: ${BOUNDARY_ADVICE}`,
      );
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

        if (Predicate.isTupleOf(chunks, 1) && onDemand) {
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
