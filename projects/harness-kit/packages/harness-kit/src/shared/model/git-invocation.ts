import { argumentGrammar, optionsNamed, type ParsedOption, readArguments } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option } from 'effect';

/**
 * The global options of git that take the next word as their value (`-C <path>`, `-c <name>=<value>`).
 */
const VALUE_OPTIONS = ['-C', '-c', '--config-env', '--git-dir', '--namespace', '--super-prefix', '--work-tree'];

/**
 * How git's arguments read up to the subcommand: its global options, a short one with its value attached
 * (`-c<setting>`).
 */
const GLOBAL_GRAMMAR = argumentGrammar(VALUE_OPTIONS, {
  attached: true,
  stopsAtOperand: true,
});

/**
 * The global options that give git a setting.
 */
const SETTING_OPTIONS = ['-c', '--config-env'];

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
  readonly options: readonly ParsedOption[];
  /**
   * The first word after the global options; none for `git` alone.
   */
  readonly subcommand: Option.Option<string>;
}

/**
 * The settings the global options give, each as written after the option: the values of `-c` and `--config-env`.
 */
const settingsOf = (options: readonly ParsedOption[]) => {
  return Array.flatMap(optionsNamed(options, SETTING_OPTIONS), (option) => {
    return Option.toArray(option.value);
  });
};

/**
 * A git command's arguments (the words after `git`) read past its global options: the subcommand, its arguments, the
 * global options and the settings they give.
 */
export const gitInvocation = (args: readonly string[]): GitInvocation => {
  const read = readArguments(args, GLOBAL_GRAMMAR);

  return {
    args: Array.drop(read.operands, 1),
    configs: settingsOf(read.options),
    options: read.options,
    subcommand: Array.head(read.operands),
  };
};
