import { Array, Boolean, Effect, Function, Option, pipe, Result, Schema, String } from 'effect';

import { codeBlock, frontMatter, type GeneratedPage, inlineCode, mdxText, pageText, table, tableCell } from '#src/shared/model/markdown.ts';

/**
 * A flag of a command, as its help shows it; `description` is empty when the flag has none. `negation` is the form that
 * sets a boolean flag to false (`--no-<name>` unless the flag renames it), `null` when it has none; a reference that
 * does not say which is refused, since nothing else in it tells.
 */
export const ReferenceFlagSchema = Schema.Struct({
  aliases: Schema.String.pipe(Schema.Array),
  description: Schema.String,
  name: Schema.String,
  negation: Schema.NullOr(Schema.String),
  required: Schema.Boolean,
  type: Schema.String,
});

/**
 * A flag of a command.
 */
type ReferenceFlag = typeof ReferenceFlagSchema.Type;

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
 * The flags of a command as a table: name with its aliases, value type, whether it is required, and what it does.
 */
const flagTable = (flags: readonly ReferenceFlag[]) => {
  return table(
    ['Flag', 'Value', 'Required', 'Description'],
    Array.map(flags, (flag) => {
      const names = Array.map([`--${flag.name}`, ...flag.aliases], inlineCode);

      return [Array.join(names, ', '), tableCell(inlineCode(flag.type)), flag.required ? 'yes' : 'no', tableCell(flag.description)];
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
 * The words of a command line after the launcher that runs the kit: the `$ ` prompt of a console session, then `npx`
 * with an optional `--prefix <folder>`.
 */
const commandWords = (code: string) => {
  const words = pipe(String.trim(code), String.split(' '), Array.filter(String.isNonEmpty));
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
 * The flag a word of a command line names, without the brackets of an optional one or the value written with `=`.
 */
const flagOf = (word: string) => {
  return pipe(word, String.replace(/^\[/u, ''), String.replace(/[=\]].*$/u, ''));
};

/**
 * Whether a word is a long flag, `--name`, rather than the `--` that ends the flags.
 */
const isLongFlag = (word: string) => {
  return pipe(word, String.startsWith('--')) && word !== '--';
};

/**
 * Every form a command line takes of a flag: its name, its aliases and its negated form, where the reference gives one.
 */
export const flagForms = ({ aliases, name, negation }: ReferenceFlag): readonly string[] => {
  return [`--${name}`, ...aliases, ...Array.fromNullishOr(negation)];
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
 * What is wrong with the words of a command line below the given command: a first word that names no subcommand where
 * the command has subcommands, or a flag that is not taken where it stands. Before a subcommand `effect/cli` takes the
 * global flags and those the command shares with it, which the reference lists with both, and no other of the
 * command's.
 */
const wordProblems = (reference: CommandLineReference, command: ReferenceCommand, words: readonly string[]): readonly string[] => {
  /**
   * The command below the given one that a word names.
   */
  const subcommandOf = (word: string) => {
    return commandAt(reference, [...command.path, word]);
  };

  const [before, named] = Array.splitWhere(words, (word) => {
    return Option.isSome(subcommandOf(word));
  });

  const line = Array.join(command.path, ' ');
  const unknown = pipe(Array.head(before), Option.filter(isCommandWord));

  if (Array.isReadonlyArrayNonEmpty(command.subcommands) && Option.isSome(unknown)) {
    return [`${line} has no command ${unknown.value}`];
  }

  const subcommand = pipe(Array.head(named), Option.flatMap(subcommandOf));

  return Option.match(subcommand, {
    onNone: () => {
      return Array.map(unknownFlags(reference, command.flags, before), (flag) => {
        return `${line} has no flag ${flag}`;
      });
    },
    onSome: (found) => {
      const shared = Array.intersection(command.flags, found.flags);

      const misplaced = Array.map(unknownFlags(reference, shared, before), (flag) => {
        return `${line} takes no flag ${flag} before a subcommand`;
      });

      return [...misplaced, ...wordProblems(reference, found, Array.drop(named, 1))];
    },
  });
};

/**
 * What is wrong with a command line of the named kit that a page writes (`<tool> …`, behind `npx` and the `$ ` prompt
 * of a console session too): each command and flag it names that the kit's command line does not have; none when the
 * code is no command line of the kit, or a message the kit prints.
 */
export const commandLineProblems = (tool: string, reference: CommandLineReference, code: string): readonly string[] => {
  const words = commandWords(code);

  if (!Array.head(words).pipe(Option.contains(tool)) || isMessage(code)) {
    return [];
  }

  return Option.match(commandAt(reference, [tool]), {
    onNone: () => {
      return [`the reference has no ${tool} command`];
    },
    onSome: (root) => {
      return wordProblems(reference, root, Array.drop(words, 1));
    },
  });
};
