import { Array, Option, pipe, Record, String } from 'effect';

import type { GitInvocation } from '#src/shared/model/git-invocation.ts';

/**
 * The setting that points git at another hooks folder, matched without regard to case as git reads it.
 */
export const HOOKS_PATH = 'core.hookspath';

/**
 * The options of `git config` that take the next word as their value (`-f <file>`, `--type <type>`).
 */
const CONFIG_VALUE_OPTIONS = ['-f', '--file', '--blob', '--type', '--comment', '--default', '--value'];

/**
 * The options and subcommands of `git config` that read, remove or rename a setting rather than write its value.
 */
const CONFIG_NON_WRITES = [
  '--get',
  '--get-all',
  '--get-regexp',
  '--get-urlmatch',
  '--get-color',
  '--get-colorbool',
  '--unset',
  '--unset-all',
  '--list',
  '-l',
  '--rename-section',
  '--remove-section',
  '--edit',
  '-e',
  'get',
  'unset',
  'list',
  'rename-section',
  'remove-section',
  'edit',
];

/**
 * The subcommand of `git config` that writes a setting, as `git config <name> <value>` does without it.
 */
const CONFIG_SET = 'set';

/**
 * The variables that give git settings through the environment: `GIT_CONFIG_KEY_<n>` names one, and
 * `GIT_CONFIG_PARAMETERS` holds them as git's `-c` does.
 */
const CONFIG_KEY_VARIABLE = /^GIT_CONFIG_KEY_\d+$/u;

/**
 * The variable that holds settings given on git's command line, which git passes on to the git it runs.
 */
const CONFIG_PARAMETERS = 'GIT_CONFIG_PARAMETERS';

/**
 * A word that assigns a variable: `NAME=value`.
 */
const ASSIGNMENT = /^([A-Za-z_]\w*)=([\s\S]*)$/u;

/**
 * Whether a setting given on git's command line is a hooks path.
 */
export const isHooksPathSetting = (setting: string) => {
  return pipe(setting, String.toLowerCase, String.startsWith(`${HOOKS_PATH}=`));
};

/**
 * The positional words of `git config`'s arguments: every option, with the value of one that takes the next word, left
 * out.
 */
const configPositionals = (args: readonly string[]): readonly string[] => {
  if (!Array.isReadonlyArrayNonEmpty(args)) {
    return [];
  }

  const word = Array.headNonEmpty(args);
  const rest = Array.tailNonEmpty(args);

  if (Array.contains(CONFIG_VALUE_OPTIONS, word)) {
    return configPositionals(Array.drop(rest, 1));
  }

  if (pipe(word, String.startsWith('-'))) {
    return configPositionals(rest);
  }

  return [word, ...configPositionals(rest)];
};

/**
 * The words of `git config` after a leading `set` subcommand, which writes as `git config <name> <value>` does.
 */
const withoutSet = (positionals: readonly string[]) => {
  if (Option.contains(Array.head(positionals), CONFIG_SET)) {
    return Array.drop(positionals, 1);
  }

  return positionals;
};

/**
 * Whether a git invocation sets core.hooksPath through `git config`: `git config [options] [set] core.hooksPath
 * <value>`, an option such as `-f <file>` or `--type <type>` before it included; reading, unsetting or renaming it does
 * not.
 */
export const configSetsHooksPath = (git: GitInvocation) => {
  const reads = Array.some(git.args, (word) => {
    return Array.contains(CONFIG_NON_WRITES, word);
  });

  if (!Option.contains(git.subcommand, 'config') || reads) {
    return false;
  }

  const named = withoutSet(configPositionals(git.args));

  return Option.exists(Array.head(named), (name) => {
    return String.toLowerCase(name) === HOOKS_PATH && named.length >= 2;
  });
};

/**
 * Whether one variable of an environment gives git a hooks path: `GIT_CONFIG_KEY_<n>=core.hooksPath`, or
 * `GIT_CONFIG_PARAMETERS` naming it.
 */
const givesHooksPath = ([name, value]: readonly [string, string]) => {
  const lower = String.toLowerCase(value);

  if (CONFIG_KEY_VARIABLE.test(name)) {
    return lower === HOOKS_PATH;
  }

  return name === CONFIG_PARAMETERS && pipe(lower, String.includes(HOOKS_PATH));
};

/**
 * Whether an environment gives git a hooks path through its variables.
 */
export const environmentGivesHooksPath = (env: { readonly [name in string]: string }) => {
  return Array.some(Record.toEntries(env), givesHooksPath);
};

/**
 * Whether a word assigns a variable that gives git a hooks path.
 */
const assignsHooksPath = (word: string) => {
  return pipe(
    word,
    String.match(ASSIGNMENT),
    Option.exists((match) => {
      return givesHooksPath([match[1] ?? '', match[2] ?? '']);
    }),
  );
};

/**
 * Whether a command's words export a variable that gives git a hooks path: `export … GIT_CONFIG_KEY_0=core.hooksPath
 * …`.
 */
export const exportsHooksPath = (words: readonly string[]) => {
  return Option.contains(Array.head(words), 'export') && Array.some(Array.drop(words, 1), assignsHooksPath);
};
