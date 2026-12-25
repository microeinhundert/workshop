import { Array, Boolean, Effect, Function, Option, pipe, Predicate, Result, Schema, String } from 'effect';

import { clusteredFlags, flagForms, flagOf, type FlagRounds, fromFirstValue, type ReferenceFlag, ReferenceFlagSchema } from '#src/shared/model/command-line-flag.ts';
import { codeBlock, frontMatter, type GeneratedPage, inlineCode, mdxText, pageText, table, tableCell } from '#src/shared/model/markdown.ts';

/**
 * A positional argument of a command, as its help shows it.
 */
const ReferenceArgumentSchema = Schema.Struct({
  description: Schema.String,
  name: Schema.String,
  required: Schema.Boolean,
  type: Schema.String,
  variadic: Schema.Boolean,
});

/**
 * A command of a kit's command line: its words from the kit's name on, what it does, how it is called, its arguments,
 * its flags (its own, then those a command above it shares with it), and the names of its subcommands.
 */
export const ReferenceCommandSchema = Schema.Struct({
  arguments: Schema.Array(ReferenceArgumentSchema),
  description: Schema.String,
  flags: Schema.Array(ReferenceFlagSchema),
  path: Schema.String.pipe(Schema.Array),
  subcommands: Schema.String.pipe(Schema.Array),
  usage: Schema.String,
});

/**
 * A command of a kit's command line.
 */
type ReferenceCommand = typeof ReferenceCommandSchema.Type;

/**
 * A kit's command line as its reference holds it (`commandReferences` of `@microeinhundert/kit-foundation`, written as
 * JSON by the kit): every command, the root's first, and the global flags every command takes.
 */
const CommandLineReferenceSchema = Schema.Struct({
  commands: Schema.Array(ReferenceCommandSchema),
  globalFlags: Schema.Array(ReferenceFlagSchema),
});

/**
 * A kit's command line.
 */
export type CommandLineReference = typeof CommandLineReferenceSchema.Type;

/**
 * Reads a kit's command line from its reference.
 */
export const decodeCommandLineReference = Schema.decodeUnknownEffect(CommandLineReferenceSchema);

/**
 * The names a page shows of a flag: its own, its aliases and, for one that is on by default, the negated form that
 * turns it off. Any other flag shows none: the negation of one that is off by default changes nothing, and where one
 * with no default (`Flag.optional`) tells "off" from "not given", its description says so.
 */
const flagNames = ({ aliases, isOnByDefault, name, negation }: ReferenceFlag) => {
  const names = pipe([`--${name}`, ...aliases], Array.map(inlineCode), Array.join(', '));

  if (!isOnByDefault || Predicate.isNull(negation)) {
    return names;
  }

  return `${names}, on unless ${inlineCode(negation)}`;
};

/**
 * The flags of a command as a table: names, value type, whether it is required, and what it does.
 */
const flagTable = (flags: readonly ReferenceFlag[]) => {
  return table(
    ['Flag', 'Value', 'Required', 'Description'],
    Array.map(flags, (flag) => {
      return [flagNames(flag), tableCell(inlineCode(flag.type)), flag.required ? 'yes' : 'no', tableCell(flag.description)];
    }),
  );
};

/**
 * One command's section: its words as the heading, its description, usage, arguments, flags and subcommands.
 */
const commandSection = (command: ReferenceCommand) => {
  const argumentsTable = table(
    ['Argument', 'Value', 'Required', 'Description'],
    Array.map(command.arguments, (argument) => {
      return [inlineCode(argument.variadic ? `${argument.name}...` : argument.name), tableCell(inlineCode(argument.type)), argument.required ? 'yes' : 'no', tableCell(argument.description)];
    }),
  );

  const subcommands = Array.map(command.subcommands, (name) => {
    return `- ${inlineCode(Array.join([...command.path, name], ' '))}`;
  });

  return Array.join(
    [
      `## ${inlineCode(Array.join(command.path, ' '))}`,
      mdxText(command.description),
      codeBlock('text', command.usage),
      ...(Array.isReadonlyArrayNonEmpty(command.arguments) ? [argumentsTable] : []),
      ...(Array.isReadonlyArrayNonEmpty(command.flags) ? [flagTable(command.flags)] : []),
      ...(Array.isReadonlyArrayNonEmpty(subcommands) ? [`Subcommands:\n\n${Array.join(subcommands, '\n')}`] : []),
    ],
    '\n\n',
  );
};

/**
 * What a command-line reference page is: where it goes below `content/docs/`, its title and description, and the
 * kit's command line.
 */
interface CommandLinePageInput {
  readonly description: string;
  readonly file: string;
  readonly reference: CommandLineReference;
  readonly title: string;
}

/**
 * A kit's command-line reference page: the global flags every command takes, then every command of its `effect/cli`
 * tree, each with its arguments and flags.
 */
export const commandLinePage = Effect.fn('commandLinePage')(function* ({ description, file, reference, title }: CommandLinePageInput) {
  const header = yield* frontMatter(title, description);

  const page: GeneratedPage = {
    file,
    text: pageText(header, [`## Global flags\n\nEvery command takes these flags.\n\n${flagTable(reference.globalFlags)}`, ...Array.map(reference.commands, commandSection)]),
  };

  return page;
});

/**
 * A fenced code block: its lines between the fences.
 */
const FENCED_BLOCK = /^(`{3,})[^\n]*\n(?<code>[\s\S]*?)^\1\s*$/gmu;

/**
 * An inline code span of single backticks.
 */
const CODE_SPAN = /`(?<code>[^`\n]+)`/gu;

/**
 * The values of a named group of every match of a pattern in a text.
 */
const groupValues = (text: string, pattern: RegExp, group: string): readonly string[] => {
  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Option.toArray(Option.fromUndefinedOr(match.groups?.[group]));
    }),
  );
};

/**
 * The code a page holds: each line of its fenced code blocks and each of its inline code spans.
 */
export const codeTexts = (text: string): readonly string[] => {
  const blockLines = Array.flatMap(groupValues(text, FENCED_BLOCK, 'code'), (code) => {
    return pipe(code, String.split('\n'), Array.filter(String.isNonEmpty));
  });

  const prose = pipe(text, String.replaceAll(FENCED_BLOCK, ''));

  return [...blockLines, ...groupValues(prose, CODE_SPAN, 'code')];
};

/**
 * Whether a code span is a message a kit prints, which starts with the kit's name but names no command.
 */
const isMessage = (code: string) => {
  return Boolean.some([pipe(code, String.includes(', ')), pipe(code, String.includes(': ')), pipe(code, String.endsWith('.'))]);
};

/**
 * A word of a command line, as a shell cuts it: a quoted text and a placeholder, `<a name>`, are whole, and a `;` ends
 * the word before it.
 */
const LINE_WORD = /(?<word>(?:"[^"]*"|'[^']*'|<[^<>\s][^<>]*>|[^\s;])+|;)/gu;

/**
 * The words of a command line after the launcher that runs the kit, up to a comment: the `$ ` prompt of a console
 * session, then `npx` with an optional `--prefix <folder>`.
 */
const commandWords = (code: string) => {
  const words = Array.takeWhile(groupValues(code, LINE_WORD, 'word'), Predicate.not(String.startsWith('#')));
  const prompted = Array.head(words).pipe(Option.contains('$')) ? Array.drop(words, 1) : words;

  if (!Array.head(prompted).pipe(Option.contains('npx'))) {
    return prompted;
  }

  const launched = Array.drop(prompted, 1);

  if (Array.head(launched).pipe(Option.contains('--prefix'))) {
    return Array.drop(launched, 2);
  }

  return launched;
};

/**
 * The command of the reference with the given words.
 */
const commandAt = (reference: CommandLineReference, path: readonly string[]) => {
  return Array.findFirst(reference.commands, (command) => {
    return Array.join(command.path, ' ') === Array.join(path, ' ');
  });
};

/**
 * Whether a word is a long flag, `--name`, rather than the `--` that ends the flags.
 */
const isLongFlag = (word: string) => {
  return pipe(word, String.startsWith('--')) && word !== '--';
};

/**
 * Each `--flag` among the words that is a form neither of the given flags nor of a global one.
 */
const unknownFlags = (reference: CommandLineReference, flags: readonly ReferenceFlag[], words: readonly string[]): readonly string[] => {
  const known = Array.flatMap([...flags, ...reference.globalFlags], flagForms);

  const named = Array.filterMap(words, (word) => {
    return Result.liftPredicate(flagOf(word), isLongFlag, Function.constVoid);
  });

  return Array.difference(named, known);
};

/**
 * Whether a word of a command line can name a subcommand, rather than being an argument or a flag.
 */
const isCommandWord = (word: string) => {
  return /^[a-z][a-z-]*$/u.test(word);
};

/**
 * The words of a command line below a command, split at its first value.
 */
interface SplitWords {
  readonly before: readonly string[];
  readonly named: readonly string[];
}

/**
 * What is wrong with the words of a command line whose first value, the head of `named`, is no subcommand of the given
 * command: that word, where the command has subcommands and takes no argument, and each flag the command does not take.
 */
const ownProblems = (reference: CommandLineReference, command: ReferenceCommand, { before, named }: SplitWords): readonly string[] => {
  const line = Array.join(command.path, ' ');
  const hasPlaceForCommand = Array.isReadonlyArrayNonEmpty(command.subcommands) && Array.isReadonlyArrayEmpty(command.arguments);
  const unknown = hasPlaceForCommand ? pipe(Array.head(named), Option.filter(isCommandWord)) : Option.none();

  // The flags after an unknown command or a placeholder, `<command>`, are that one's, which nothing here knows.
  const flags = unknownFlags(reference, command.flags, hasPlaceForCommand ? before : [...before, ...named]);

  return [
    ...Array.map(flags, (flag) => {
      return `${line} has no flag ${flag}`;
    }),
    ...Array.map(Option.toArray(unknown), (word) => {
      return `${line} has no command ${word}`;
    }),
  ];
};

/**
 * A command a line reached, with the flags taken out of the line before the command's own.
 */
interface ReachedCommand {
  readonly command: ReferenceCommand;
  readonly earlier: FlagRounds;
}

/**
 * What is wrong with the words of a command line below the given command: a word in the place of a subcommand that is
 * none, or a flag that is not taken where it stands. Before a subcommand `effect/cli` takes the global flags and those
 * the command shares with it, which the reference lists with both, and no other of the command's.
 */
const wordProblems = (reference: CommandLineReference, { command, earlier }: ReachedCommand, words: readonly string[]): readonly string[] => {
  const line = Array.join(command.path, ' ');
  const own = Array.difference(command.flags, Array.flatten(Array.drop(earlier, 1)));
  const named = fromFirstValue([...earlier, own], words);
  const before = Array.dropRight(words, named.length);

  const subcommand = Option.flatMap(Array.head(named), (word) => {
    return commandAt(reference, [...command.path, word]);
  });

  return Option.match(subcommand, {
    onNone: () => {
      return ownProblems(reference, command, {
        before,
        named,
      });
    },
    onSome: (found) => {
      const shared = Array.intersection(command.flags, found.flags);

      const misplaced = Array.map(unknownFlags(reference, shared, before), (flag) => {
        return `${line} takes no flag ${flag} before a subcommand`;
      });

      const below = {
        command: found,
        earlier: [...earlier, Array.intersection(own, found.flags)],
      };

      return [...misplaced, ...wordProblems(reference, below, Array.drop(named, 1))];
    },
  });
};

/**
 * Whether the words of a line leave a square bracket open, as a usage line does before the `|` of `[--a | --b]`. A
 * bracket in a quoted text opens nothing.
 */
const hasOpenBracket = (words: readonly string[]) => {
  const unquoted = pipe(words, Array.join(' '), String.replaceAll(/"[^"]*"|'[^']*'/gu, ''));

  return pipe(unquoted, String.split('[')).length > pipe(unquoted, String.split(']')).length;
};

/**
 * The words of a line up to the sign that joins another command to it, and that sign with the words after it. A `|`
 * between the brackets of a usage line parts two choices and joins nothing.
 */
const splitAtJoin = (words: readonly string[]) => {
  return Array.splitWhere(words, (word, index) => {
    if (word !== '|') {
      return /^(?:&&?|\|\||;)$/u.test(word);
    }

    return !hasOpenBracket(Array.take(words, index));
  });
};

/**
 * What is wrong with a command line of the named kit that a page writes (`<tool> …`, behind `npx` and the `$ ` prompt
 * of a console session too): each command and long flag it names that the kit's command line does not have; none when
 * the code is no command line of the kit, or a message the kit prints. A command joined to it by `&&`, `|` or the like
 * is read on its own, and the words after `--`, which are arguments whatever they look like, and those after a
 * redirection are left alone.
 */
export const commandLineProblems = (tool: string, reference: CommandLineReference, code: string): readonly string[] => {
  const [words, joined] = splitAtJoin(commandWords(code));

  if (!Array.head(words).pipe(Option.contains(tool)) || isMessage(code)) {
    return [];
  }

  return Option.match(commandAt(reference, [tool]), {
    onNone: () => {
      return [`the reference has no ${tool} command`];
    },
    onSome: (root) => {
      const [line] = Array.splitWhere(words, (word) => {
        return /^(?:--|\d?>>?|<)$/u.test(word);
      });

      const reached = {
        command: root,
        earlier: [reference.globalFlags],
      };

      return [...wordProblems(reference, reached, pipe(line, Array.drop(1), Array.flatMap(clusteredFlags))), ...commandLineProblems(tool, reference, pipe(joined, Array.drop(1), Array.join(' ')))];
    },
  });
};
