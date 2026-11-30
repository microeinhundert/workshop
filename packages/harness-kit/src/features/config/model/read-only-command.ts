import { Array, Function, Match, Option, pipe, String } from 'effect';

/**
 * A shell word without anything a shell expands or treats as syntax: plain characters, single-quoted text and
 * double-quoted text without `$`, backticks or backslashes.
 */
const WORD = globalThis.String.raw`(?:[\w./:=@%+,*~^-]|'[^'\n]*'|"[^"$\u0060\\\n]*")+`;

/**
 * A pipeline of simple commands made of such words, and nothing else: no lists, redirections, substitutions or
 * expansions.
 */
const PLAIN_PIPELINE = new RegExp(globalThis.String.raw`^\s*${WORD}(?:[ \t]+${WORD})*(?:[ \t]*\|[ \t]*${WORD}(?:[ \t]+${WORD})*)*\s*$`, 'u');

/**
 * Each word of a simple command, quotes included.
 */
const WORDS = new RegExp(WORD, 'gu');

/**
 * Programs that only read, whatever their arguments.
 */
const READING_PROGRAMS = ['basename', 'cat', 'cmp', 'date', 'df', 'diff', 'dirname', 'du', 'echo', 'egrep', 'fgrep', 'file', 'grep', 'head', 'jq', 'ls', 'printf', 'pwd', 'readlink', 'realpath', 'stat', 'tail', 'tree', 'wc', 'which', 'whoami'];

/**
 * The git subcommands that only read.
 */
const READING_GIT_SUBCOMMANDS = ['blame', 'describe', 'diff', 'grep', 'log', 'ls-files', 'rev-parse', 'shortlog', 'show', 'status'];

/**
 * The `find` primaries that run commands or write files.
 */
const WRITING_FIND_PRIMARIES = ['-delete', '-exec', '-execdir', '-fls', '-fprint', '-fprint0', '-fprintf', '-ok', '-okdir'];

/**
 * A word with its quotes removed.
 */
const unquoted = (word: string) => {
  return pipe(word, String.replaceAll(/'([^']*)'|"([^"]*)"/gu, '$1$2'));
};

/**
 * The words of a simple command, unquoted.
 */
const wordsOf = (command: string) => {
  return pipe(
    command,
    String.matchAll(WORDS),
    Array.fromIterable,
    Array.map((match) => {
      return unquoted(match[0]);
    }),
  );
};

/**
 * Whether no word starts with one of the given prefixes.
 */
const withoutPrefixes = (words: readonly string[], prefixes: readonly string[]) => {
  return !Array.some(words, (word) => {
    return Array.some(prefixes, (prefix) => {
      return pipe(word, String.startsWith(prefix));
    });
  });
};

/**
 * Whether a simple command, as its words, only reads: a program of {@link READING_PROGRAMS}, a reading git subcommand
 * that writes no `--output` file, `find` without a primary that runs or writes, or `rg` without a `--pre` command.
 */
const readsOnly = (words: readonly string[]) => {
  return Option.match(Array.head(words), {
    onNone: Function.constFalse,
    onSome: (program) => {
      return Match.value(program).pipe(
        Match.when('git', () => {
          return (
            Option.exists(Array.get(words, 1), (subcommand) => {
              return Array.contains(READING_GIT_SUBCOMMANDS, subcommand);
            }) && withoutPrefixes(words, ['--output'])
          );
        }),
        Match.when('find', () => {
          return withoutPrefixes(words, WRITING_FIND_PRIMARIES);
        }),
        Match.when('rg', () => {
          return withoutPrefixes(words, ['--pre']);
        }),
        Match.orElse(() => {
          return Array.contains(READING_PROGRAMS, program);
        }),
      );
    },
  });
};

/**
 * Whether a Bash command only reads, judged on its text alone: a pipeline of plain commands that each only read. Any
 * other syntax (a list, a redirection, a substitution, an expansion) makes it not read-only, so the judgement errs on the
 * side of refusing.
 */
export const isReadOnlyCommand = (command: string) => {
  if (!PLAIN_PIPELINE.test(command)) {
    return false;
  }

  return Array.every(String.split(command, '|'), (segment) => {
    return readsOnly(wordsOf(segment));
  });
};

/**
 * The words of a command that runs harness-kit, after the program: `harness-kit …`, `npx [flags] harness-kit …`, or
 * `node <…>/harness-kit/dist/cli.mjs …`.
 */
const harnessKitArguments = (words: readonly string[]): Option.Option<readonly string[]> => {
  const program = Array.head(words);

  if (Option.exists(program, String.endsWith('harness-kit'))) {
    return Option.some(Array.drop(words, 1));
  }

  if (Option.contains(program, 'npx')) {
    return harnessKitArguments(Array.dropWhile(Array.drop(words, 1), String.startsWith('-')));
  }

  if (Option.contains(program, 'node') && Option.exists(Array.get(words, 1), String.endsWith('harness-kit/dist/cli.mjs'))) {
    return Option.some(Array.drop(words, 2));
  }

  return Option.none();
};

/**
 * The arguments without a `--config <path>` or `--config=<path>` flag.
 */
const withoutConfigFlag = (words: readonly string[]): readonly string[] => {
  return Option.match(
    Array.findFirstIndex(words, (word) => {
      return word === '--config' || pipe(word, String.startsWith('--config='));
    }),
    {
      onNone: Function.constant(words),
      onSome: (index) => {
        return withoutConfigFlag(Array.appendAll(Array.take(words, index), Array.drop(words, index + (Option.contains(Array.get(words, index), '--config') ? 2 : 1))));
      },
    },
  );
};

/**
 * Whether a Bash command runs `harness-kit config check`, alone, which reads the configuration and changes nothing.
 */
export const isConfigCheckCommand = (command: string) => {
  if (!PLAIN_PIPELINE.test(command) || pipe(command, String.includes('|'))) {
    return false;
  }

  return Option.exists(harnessKitArguments(wordsOf(command)), (args) => {
    return Array.isReadonlyArrayNonEmpty(args) && Array.join(Array.take(withoutConfigFlag(args), 2), ' ') === 'config check';
  });
};
