import type { Invocation } from '@studio/shell-syntax';
import { Array, Function, Option, pipe, Predicate, Record, Result, String } from 'effect';
import { ChildProcess } from 'effect/process';

import type { CommandTable } from '#src/features/command/model/command-table.ts';

/**
 * One command a command table screens:
 *
 * - `argv`: its words as written, the program first, for messages.
 * - `args`: the words after the program (and after a launcher such as `bundle exec`).
 * - `words`: the words its lists are matched against: its arguments without options and their values, a subcommand
 *   alias expanded and the subcommand prefix taken off; for a table without a tool, its program first.
 * - `invocation`: the command the parser read, with its folder and wrappers; none for a command matched in the raw text
 *   of a line the parser could not read completely.
 */
export interface CommandCall {
  readonly args: readonly string[];
  readonly argv: readonly string[];
  readonly invocation: Option.Option<Invocation>;
  readonly words: readonly string[];
}

/**
 * The separators of a line's raw text, read when the parser could not read the line completely.
 */
const RAW_SEPARATORS = /[;&|()\n`]+/u;

/**
 * The quotes left out of a raw word.
 */
const RAW_QUOTES = /["']/gu;

/**
 * A `NAME=value` word before a program.
 */
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/u;

/**
 * The name of a program, without the folder it is named in.
 */
export const programName = (program: string) => {
  return pipe(program, String.split('/'), Array.lastNonEmpty);
};

/**
 * The words of a text, split at blanks.
 */
export const wordsOf = (text: string) => {
  return pipe(text, String.trim, String.split(/\s+/u), Array.filter(String.isNonEmpty));
};

/**
 * Tells two lists of words apart word by word.
 */
const WORDS_EQUIVALENCE = Array.makeEquivalence(String.Equivalence);

/**
 * Whether words start with the given words.
 */
export const startsWithWords = (words: readonly string[], prefix: readonly string[]) => {
  return WORDS_EQUIVALENCE(Array.take(words, prefix.length), prefix);
};

/**
 * Whether a word is an option (`-n`, `--context=x`); a lone `-` is a word.
 */
const isOption = (word: string) => {
  return pipe(word, String.startsWith('-')) && word.length > 1;
};

/**
 * Whether a word ends the options, `--`.
 */
const isEndOfOptions = (word: string) => {
  return String.Equivalence(word, '--');
};

/**
 * The words of arguments without their options and option values: a value option of `valueFlags` takes the next word,
 * unless written with its value (`--context=x`); after `--` every word counts.
 */
const plainWords = (args: readonly string[], valueFlags: readonly string[]): readonly string[] => {
  return Option.match(Array.head(args), {
    onNone: Array.empty<string>,
    onSome: (first) => {
      if (isEndOfOptions(first)) {
        return Array.drop(args, 1);
      }

      if (Array.contains(valueFlags, first)) {
        return plainWords(Array.drop(args, 2), valueFlags);
      }

      if (isOption(first)) {
        return plainWords(Array.drop(args, 1), valueFlags);
      }

      return [first, ...plainWords(Array.drop(args, 1), valueFlags)];
    },
  });
};

/**
 * The words with the first one expanded when it is a subcommand alias of the table.
 */
const expandAlias = (table: CommandTable, words: readonly string[]) => {
  return Option.match(Array.head(words), {
    onNone: Function.constant(words),
    onSome: (first) => {
      return Option.match(Record.get(table.subcommandAliases ?? {}, first), {
        onNone: Function.constant(words),
        onSome: (expanded) => {
          return [...wordsOf(expanded), ...Array.drop(words, 1)];
        },
      });
    },
  });
};

/**
 * The words without the table's subcommand prefix; none when they do not start with it.
 */
const withoutPrefix = (table: CommandTable, words: readonly string[]) => {
  const prefix = table.subcommandPrefix ?? [];

  return Option.as(
    Option.liftPredicate(words, (candidate) => {
      return startsWithWords(candidate, prefix);
    }),
    Array.drop(words, prefix.length),
  );
};

/**
 * The names the table's tool goes by: its name and its aliases.
 */
export const toolNames = (table: CommandTable) => {
  return [...Option.toArray(Option.fromUndefinedOr(table.tool)), ...(table.aliases ?? [])];
};

/**
 * The words with a launcher of the table (`bundle exec`) taken off their start, if they start with one.
 */
const withoutLauncher = (table: CommandTable, argv: readonly string[]) => {
  const launcher = Array.findFirst(table.launchers ?? [], (written) => {
    return startsWithWords(Array.map(argv, programName), wordsOf(written));
  });

  return Option.match(launcher, {
    onNone: Function.constant(argv),
    onSome: (written) => {
      return Array.drop(argv, wordsOf(written).length);
    },
  });
};

/**
 * The command the table screens in a command's words (the program first), with the invocation the parser read it
 * from; none when it is another program's, or lacks the table's subcommand prefix.
 */
export const commandCall = (table: CommandTable, argv: readonly string[], invocation: Option.Option<Invocation>) => {
  const launched = withoutLauncher(table, argv);

  return Option.flatMap(Array.head(launched), (program): Option.Option<CommandCall> => {
    const args = Array.drop(launched, 1);
    const valueFlags = [...(table.globalValueFlags ?? []), ...Option.toArray(Option.fromUndefinedOr(table.context?.flag))];
    const words = expandAlias(table, plainWords(args, valueFlags));

    if (Predicate.isUndefined(table.tool)) {
      return Option.some({
        args,
        argv,
        invocation,
        words: [programName(program), ...words],
      });
    }

    if (!Array.contains(toolNames(table), programName(program))) {
      return Option.none();
    }

    return Option.map(withoutPrefix(table, words), (screened) => {
      return {
        args,
        argv,
        invocation,
        words: screened,
      };
    });
  });
};

/**
 * The commands a parsed command runs, a pipe's commands one by one.
 */
export const standardCommands = (command: ChildProcess.Command): readonly ChildProcess.StandardCommand[] => {
  if (ChildProcess.isPipedCommand(command)) {
    return [...standardCommands(command.left), ...standardCommands(command.right)];
  }

  return [command];
};

/**
 * The words of a command as text, the program first; a redacted word counts as none.
 */
export const commandArgv = (command: ChildProcess.StandardCommand) => {
  return Array.filter([command.command, ...command.args], Predicate.isString);
};

/**
 * The commands the table screens among those the parser read.
 */
export const parsedCalls = (table: CommandTable, invocations: readonly Invocation[]) => {
  return Array.flatMap(invocations, (invocation) => {
    return Array.flatMap(standardCommands(invocation.command), (command) => {
      return Option.toArray(commandCall(table, commandArgv(command), Option.some(invocation)));
    });
  });
};

/**
 * The words of a line's raw text, read without the parser: the text split at `;`, `&`, `|`, parentheses, backticks and
 * newlines, each part split at blanks with its quotes left out.
 */
export const rawSegments = (source: string) => {
  return Array.map(String.split(source, RAW_SEPARATORS), (segment) => {
    return wordsOf(pipe(segment, String.replaceAll(RAW_QUOTES, '')));
  });
};

/**
 * The words of one raw segment from where its command starts: for a table with a tool, from each word that names the
 * tool (behind `sudo` or `time` as well); otherwise past its `NAME=value` words.
 */
const rawCommandStarts = (table: CommandTable, words: readonly string[]) => {
  if (Predicate.isUndefined(table.tool)) {
    return [
      Array.dropWhile(words, (word) => {
        return ASSIGNMENT.test(word);
      }),
    ];
  }

  return Array.filterMap(words, (word, index) => {
    if (Array.contains(toolNames(table), programName(word))) {
      return Result.succeed(Array.drop(words, index));
    }

    return Result.failVoid;
  });
};

/**
 * The commands the table screens in a line's raw text ({@link rawSegments}).
 */
export const rawCalls = (table: CommandTable, source: string) => {
  return pipe(
    rawSegments(source),
    Array.flatMap((words) => {
      return rawCommandStarts(table, words);
    }),
    Array.flatMap((argv) => {
      return Option.toArray(commandCall(table, argv, Option.none()));
    }),
  );
};
