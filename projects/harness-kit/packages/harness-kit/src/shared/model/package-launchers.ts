import { Array, Boolean, Function, Match, Option, pipe, Predicate, Result, String } from 'effect';

/**
 * The commands of the package managers that run an installed (or fetched) package's program with the words after
 * them, each as its words joined by a space.
 */
const LAUNCHERS: readonly string[] = ['npx', 'npm exec', 'npm x', 'pnpm exec', 'pnpm dlx', 'pnpx', 'yarn exec', 'yarn dlx', 'bunx', 'bun x', 'uv run', 'uvx', 'pipx run'];

/**
 * The launcher options that take the next word as their value: the package to fetch, the packages, Python version, folder
 * or environment file `uv run` and `uvx` take, and the package `pipx run` takes.
 */
const VALUE_OPTIONS: readonly string[] = ['-p', '--package', '--with', '--with-requirements', '--with-editable', '--python', '--directory', '--project', '--env-file', '--group', '--extra', '--index', '--index-url', '--from', '--spec', '--pip-args'];

/**
 * The launcher options that take no value, which the reading of a launcher's words knows: any other option may take the
 * next word as its value, so the program may be that word or a later one.
 */
const FLAG_OPTIONS: readonly string[] = [
  '-y',
  '--yes',
  '-q',
  '--quiet',
  '-v',
  '--verbose',
  '--no-install',
  '--bun',
  '--no-project',
  '--isolated',
  '--frozen',
  '--locked',
  '--offline',
  '--no-sync',
  '--no-cache',
  '--no-config',
  '--active',
  '--no-dev',
  '--all-extras',
  '--no-env-file',
  '--no-workspace',
  '--system',
  '--no-progress',
  '--native-tls',
  '--refresh',
  '--reinstall',
];

/**
 * The launcher options that change the folder the command runs in or resolves its files from (`uv run --project` only
 * picks the project and leaves the folder).
 */
export const FOLDER_OPTIONS: readonly string[] = ['--directory'];

/**
 * A command as its words, the program first.
 */
type Words = readonly [string, ...string[]];

/**
 * What a launcher's words hold: the command it runs, as read, the folder its options move it to, and the commands that
 * are possible when an option the launcher table does not know came before the program (its value may be the next word),
 * which start at each later word.
 */
export interface Launched {
  readonly command: Words;
  readonly folder: Option.Option<string>;
  readonly guesses: readonly Words[];
}

/**
 * Whether a word is an option the launcher table does not know: it may take the next word as its value.
 */
const isUnknownOption = (word: string) => {
  return Boolean.every([pipe(word, String.startsWith('-')), !pipe(word, String.includes('=')), !Array.contains(VALUE_OPTIONS, word), !Array.contains(FLAG_OPTIONS, word)]);
};

/**
 * The value an option gives, attached (`--directory=D`) or in the next word.
 */
const optionValue = (word: string, next: Option.Option<string>) => {
  if (!Array.contains(FOLDER_OPTIONS, pipe(word, String.split('='), Array.headNonEmpty))) {
    return Option.none<string>();
  }

  if (pipe(word, String.includes('='))) {
    return Option.some(pipe(word, String.split('='), Array.drop(1), Array.join('=')));
  }

  return next;
};

/**
 * The words of a launcher after its options (and a `--` that ends them), the folder its options name, and whether an
 * option the table does not know came before them.
 */
interface ReadOptions {
  readonly folder: Option.Option<string>;
  readonly rest: readonly string[];
  readonly unknown: boolean;
}

/**
 * Reads a launcher's options off the front of its words.
 */
const readOptions = (words: readonly string[], read: ReadOptions): ReadOptions => {
  const [word, ...rest] = words;

  if (Predicate.isUndefined(word)) {
    return read;
  }

  if (!pipe(word, String.startsWith('-'))) {
    return {
      ...read,
      rest: words,
    };
  }

  return Match.value(word).pipe(
    Match.when('--', () => {
      return {
        ...read,
        rest,
      };
    }),
    Match.orElse(() => {
      return readOptions(Array.drop(words, Array.contains(VALUE_OPTIONS, word) ? 2 : 1), {
        folder: Option.orElse(optionValue(word, Array.head(rest)), Function.constant(read.folder)),
        rest: [],
        unknown: read.unknown || isUnknownOption(word),
      });
    }),
  );
};

/**
 * The words a launcher takes off the front of a command: how many words it has.
 */
const launcherLength = (launcher: string) => {
  return String.split(launcher, ' ').length;
};

/**
 * The commands that start at each later word of the given words, none of which is an option.
 */
const guessesFrom = (words: readonly string[]): readonly Words[] => {
  return pipe(
    Array.drop(words, 1),
    Array.map((_, index) => {
      return Array.drop(words, index + 1);
    }),
    Array.filterMap((suffix) => {
      const [first, ...rest] = suffix;

      if (Predicate.isUndefined(first) || pipe(first, String.startsWith('-'))) {
        return Result.failVoid;
      }

      return Result.succeed<Words>([first, ...rest]);
    }),
  );
};

/**
 * What a package launcher (`npx`, `npm exec`, `pnpm exec`, `pnpm dlx`, `bunx`, `bun x`, `uv run`, `uvx`, `pipx run`,
 * `yarn exec`) runs: its command as its words, the program first (`prettier --write a.ts` for `pnpm exec prettier
 * --write a.ts` or `npx -y prettier --write a.ts`), the folder its `--directory` option names, and the
 * other commands it may run when an option the table does not know comes first; none for words that start with no
 * launcher or name no program after it.
 */
export const launchedAs = (words: readonly string[]): Option.Option<Launched> => {
  const launcher = Array.findFirst(LAUNCHERS, (candidate) => {
    return Array.join(Array.take(words, launcherLength(candidate)), ' ') === candidate;
  });

  return Option.flatMap(launcher, (found) => {
    const read = readOptions(Array.drop(words, launcherLength(found)), {
      folder: Option.none(),
      rest: [],
      unknown: false,
    });

    return Option.map(Option.liftPredicate(read.rest, Array.isReadonlyArrayNonEmpty), (command) => {
      return {
        command,
        folder: read.folder,
        guesses: read.unknown ? guessesFrom(command) : [],
      };
    });
  });
};

/**
 * The command a package launcher runs, as its words, the program first (`launchedAs`); none for words that start with no
 * launcher or name no program after it.
 */
export const launchedCommand = (words: readonly string[]): Option.Option<readonly [string, ...string[]]> => {
  return Option.map(launchedAs(words), ({ command }) => {
    return command;
  });
};
