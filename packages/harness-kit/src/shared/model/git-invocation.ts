import { Array, Function, Option, pipe, String } from 'effect';

/**
 * The global options of git that take the next word as their value (`-C <path>`, `-c <name>=<value>`).
 */
const VALUE_OPTIONS = ['-C', '-c', '--config-env', '--git-dir', '--namespace', '--super-prefix', '--work-tree'];

/**
 * The global options that give git a setting.
 */
const SETTING_OPTIONS = ['-c', '--config-env'];

/**
 * A git command line read past its global options:
 *
 * - `configs`: the settings its `-c <name>=<value>`, `-c<name>=<value>` and `--config-env[=]<name>=<variable>` give it,
 *   each as written after the option (`core.hooksPath=.husky`).
 * - `subcommand`: the first word after the global options; none for `git` alone.
 * - `args`: the words after the subcommand.
 */
export interface GitInvocation {
  readonly args: readonly string[];
  readonly configs: readonly string[];
  readonly subcommand: Option.Option<string>;
}

/**
 * The setting a global option gives with its value, if it is one that sets one.
 */
const settingOf = (option: string, value: string) => {
  return Option.as(
    Option.liftPredicate(option, (name) => {
      return Array.contains(SETTING_OPTIONS, name);
    }),
    value,
  );
};

/**
 * The setting a global option written with its value in one word gives: `-c<setting>` or `--config-env=<setting>`.
 */
const joinedSetting = (word: string) => {
  if (pipe(word, String.startsWith('--config-env='))) {
    return Option.some(pipe(word, String.slice('--config-env='.length)));
  }

  if (pipe(word, String.startsWith('-c')) && word.length > 2) {
    return Option.some(pipe(word, String.slice(2)));
  }

  return Option.none();
};

/**
 * Reads git's arguments past its global options, collecting the settings they give.
 */
const readGlobals = (args: readonly string[], configs: readonly string[]): GitInvocation => {
  return Option.match(Array.head(args), {
    onNone: () => {
      return {
        args: [],
        configs,
        subcommand: Option.none(),
      };
    },
    onSome: (first) => {
      if (Array.contains(VALUE_OPTIONS, first)) {
        const value = Option.getOrElse(Array.get(args, 1), Function.constant(''));

        return readGlobals(Array.drop(args, 2), [...configs, ...Option.toArray(settingOf(first, value))]);
      }

      if (pipe(first, String.startsWith('-'))) {
        return readGlobals(Array.drop(args, 1), [...configs, ...Option.toArray(joinedSetting(first))]);
      }

      return {
        args: Array.drop(args, 1),
        configs,
        subcommand: Option.some(first),
      };
    },
  });
};

/**
 * A git command's arguments (the words after `git`) read past its global options: the subcommand, its arguments and
 * the settings the global options give.
 */
export const gitInvocation = (args: readonly string[]) => {
  return readGlobals(args, []);
};
