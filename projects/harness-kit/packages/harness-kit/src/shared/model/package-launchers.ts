import { Array, Function, Match, Option, pipe, String } from 'effect';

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
 * The words after a launcher's options (and a `--` that ends them).
 */
const afterOptions = (words: readonly string[]): readonly string[] => {
  return Option.match(Array.head(words), {
    onNone: Function.constant(words),
    onSome: (word) => {
      return Match.value(word).pipe(
        Match.when('--', () => {
          return Array.drop(words, 1);
        }),
        Match.when(String.startsWith('-'), () => {
          return afterOptions(Array.drop(words, Array.contains(VALUE_OPTIONS, word) ? 2 : 1));
        }),
        Match.orElse(Function.constant(words)),
      );
    },
  });
};

/**
 * The words a launcher takes off the front of a command: how many words it has.
 */
const launcherLength = (launcher: string) => {
  return String.split(launcher, ' ').length;
};

/**
 * The command a package launcher (`npx`, `npm exec`, `pnpm exec`, `pnpm dlx`, `bunx`, `bun x`, `uv run`, `uvx`, `pipx run`,
 * `yarn exec`) runs, as its words, the
 * program first: `prettier --write a.ts` for `pnpm exec prettier --write a.ts` or `npx -y prettier --write a.ts`; none
 * for words that start with no launcher or name no program after it.
 */
export const launchedCommand = (words: readonly string[]): Option.Option<readonly [string, ...string[]]> => {
  const launcher = Array.findFirst(LAUNCHERS, (candidate) => {
    return Array.join(Array.take(words, launcherLength(candidate)), ' ') === candidate;
  });

  return pipe(
    launcher,
    Option.map((found) => {
      return afterOptions(Array.drop(words, launcherLength(found)));
    }),
    Option.filter(Array.isReadonlyArrayNonEmpty),
  );
};
