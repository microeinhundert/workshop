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
 * A global option of git as written before the subcommand: its name (`-C`, `--git-dir`, `--no-pager`) and its value,
 * from the next word or after `=`; none for an option without one.
 */
export interface GitGlobalOption {
  readonly name: string;
  readonly value: Option.Option<string>;
}

/**
 * A git command line read past its global options.
 */
export interface GitInvocation {
  /**
   * The words after the subcommand.
   */
  readonly args: readonly string[];
  /**
   * The settings its `-c <name>=<value>`, `-c<name>=<value>` and `--config-env[=]<name>=<variable>` give it, each as
   * written after the option (`core.hooksPath=.husky`).
   */
  readonly configs: readonly string[];
  /**
   * Every global option, in the order written, with its value.
   */
  readonly options: readonly GitGlobalOption[];
  /**
   * The first word after the global options; none for `git` alone.
   */
  readonly subcommand: Option.Option<string>;
}

/**
 * The global options and settings read so far.
 */
type ReadGlobals = Pick<GitInvocation, 'configs' | 'options'>;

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
 * A global option written with its value in one word (`--git-dir=.git`), or alone (`--no-pager`).
 */
const optionWord = (word: string): GitGlobalOption => {
  return pipe(
    word,
    String.indexOf('='),
    Option.match({
      onNone: () => {
        return {
          name: word,
          value: Option.none(),
        };
      },
      onSome: (separator) => {
        return {
          name: pipe(word, String.slice(0, separator)),
          value: Option.some(pipe(word, String.slice(separator + 1))),
        };
      },
    }),
  );
};

/**
 * What the globals read so far become with one more option and the setting it gives, if any.
 */
const withOption = (read: ReadGlobals, option: GitGlobalOption, setting: Option.Option<string>): ReadGlobals => {
  return {
    configs: [...read.configs, ...Option.toArray(setting)],
    options: [...read.options, option],
  };
};

/**
 * The globals read so far with the option that opens the arguments, and the arguments after it: a value option takes
 * the next word as its value.
 */
const readOption = (args: readonly string[], first: string, read: ReadGlobals) => {
  if (Array.contains(VALUE_OPTIONS, first)) {
    const value = Option.getOrElse(Array.get(args, 1), Function.constant(''));

    const option = {
      name: first,
      value: Option.some(value),
    };

    return {
      read: withOption(read, option, settingOf(first, value)),
      rest: Array.drop(args, 2),
    };
  }

  return {
    read: withOption(read, optionWord(first), joinedSetting(first)),
    rest: Array.drop(args, 1),
  };
};

/**
 * Reads git's arguments past its global options, collecting the options and the settings they give.
 */
const readGlobals = (args: readonly string[], read: ReadGlobals): GitInvocation => {
  return Option.match(Array.head(args), {
    onNone: () => {
      return {
        ...read,
        args: [],
        subcommand: Option.none(),
      };
    },
    onSome: (first) => {
      if (pipe(first, String.startsWith('-'))) {
        const next = readOption(args, first, read);

        return readGlobals(next.rest, next.read);
      }

      return {
        ...read,
        args: Array.drop(args, 1),
        subcommand: Option.some(first),
      };
    },
  });
};

/**
 * A git command's arguments (the words after `git`) read past its global options: the subcommand, its arguments, the
 * global options and the settings they give.
 */
export const gitInvocation = (args: readonly string[]) => {
  return readGlobals(args, {
    configs: [],
    options: [],
  });
};
