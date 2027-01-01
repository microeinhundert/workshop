// oxlint-disable eslint/no-restricted-imports -- by path, as harness.config.ts says.

import type { LineCommand } from '@microeinhundert/harness-kit';
import { Array, Function, Option, pipe, Predicate, Result, String, Struct } from '@microeinhundert/harness-kit/effect';

import { firstCapture, matchesAny } from './bash-calls.ts';

/**
 * An option that has npm say nothing of its own, not even that a script is missing.
 */
const SILENT_OPTION = /^(?:-s|--silent)$/u;

/**
 * An option whose next word is the folder npm runs in.
 */
const FOLDER_OPTION = /^(?:-C|--prefix)$/u;

/**
 * The same option with the folder in one word with it, as its one capture.
 */
const JOINED_FOLDER = /^--prefix=(.*)$/su;

/**
 * The names npm has for running a script.
 */
const RUN_COMMAND = /^(?:run|run-script)$/u;

/**
 * Whether npm has an answer for a script that the manifest does not list: `env` prints the environment, `start` may run
 * a `server.js`, and `restart` runs the scripts for stopping and starting.
 */
const isAnsweredByNpm = matchesAny([/^(?:env|restart|start)$/u]);

/**
 * Whether an option leaves a run of a script what it is, but for where it runs and what
 * npm prints. Any other may make another run of it (`--if-present`, `--workspace`).
 */
const isKnownOption = matchesAny([SILENT_OPTION, FOLDER_OPTION, JOINED_FOLDER]);

/**
 * A silent run of a script, as the words behind `npm` name it.
 */
export interface SilentRun {
  /**
   * The folder an option names, as it is written; none where none does.
   */
  readonly named: Option.Option<string>;
  readonly script: string;
}

/**
 * The words behind `npm`, told apart by what npm reads each as.
 */
interface NpmWords {
  /**
   * The folders the options name, the last of which npm runs in.
   */
  readonly folders: readonly string[];
  /**
   * The command and what it is given.
   */
  readonly operands: readonly string[];
  readonly options: readonly string[];
}

/**
 * Tells the words behind `npm` apart. An option at their end that lacks its folder counts as a folder that is empty.
 */
const npmWords = (words: readonly string[]): NpmWords => {
  const placed = Array.zip([...words, ''], ['', ...words]);

  const folders = Array.filterMap(placed, ([word, before]) => {
    if (FOLDER_OPTION.test(before)) {
      return Result.succeed(word);
    }

    return Result.fromOption(firstCapture(word, JOINED_FOLDER), Function.constVoid);
  });

  const others = Array.filterMap(placed, ([word, before]) => {
    if (FOLDER_OPTION.test(before)) {
      return Result.failVoid;
    }

    return Result.succeed(word);
  });

  return {
    folders,
    operands: Array.filter(others, (word) => {
      return String.isNonEmpty(word) && !String.startsWith(word, '-');
    }),
    options: Array.filter(others, String.startsWith('-')),
  };
};

/**
 * Whether npm's options have it say nothing, with none among them that this reading does not know.
 */
const areSilent = (options: readonly string[]) => {
  return Array.every(options, isKnownOption) && Array.some(options, matchesAny([SILENT_OPTION]));
};

/**
 * The silent run of a script that the words behind `npm` name, without those behind a `--`, which are the script's.
 * None for any other command of npm, for a run whose missing script npm names itself, for one with an option this
 * reading does not know, and for a script npm answers for without the manifest.
 */
const silentRunOf = (words: readonly string[]): Option.Option<SilentRun> => {
  const { folders, operands, options } = npmWords(words);

  if (!areSilent(options) || !Option.exists(Array.head(operands), matchesAny([RUN_COMMAND]))) {
    return Option.none();
  }

  return pipe(
    Array.get(operands, 1),
    Option.filter(Predicate.not(isAnsweredByNpm)),
    Option.map((script) => {
      return {
        named: Array.last(folders),
        script,
      };
    }),
  );
};

/**
 * Whether a program in front of a command keeps the line from telling the run: `ssh` runs it on another host, whose
 * files these are not, and `xargs` and `parallel` give it words of their own, which npm may read as options.
 */
const hidesRun = matchesAny([/^(?:parallel|ssh|xargs)$/u]);

/**
 * The silent run of a script that a command makes; none where it makes none,
 * and where the line does not tell a word that npm reads, or that it runs here.
 */
export const silentRunIn = ({ args, program, wrappers }: LineCommand) => {
  if (!Option.contains(program, 'npm') || Array.some(wrappers, hidesRun)) {
    return Option.none<SilentRun>();
  }

  return pipe(
    args,
    Array.map(Struct.get('value')),
    Array.takeWhile((word) => {
      return !Option.contains(word, '--');
    }),
    Option.all,
    Option.flatMap(silentRunOf),
  );
};
