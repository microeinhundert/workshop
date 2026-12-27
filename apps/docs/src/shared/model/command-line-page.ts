import { Array, Effect, pipe, Predicate } from 'effect';

import type { ReferenceFlag } from '#src/shared/model/command-line-flag.ts';
import type { CommandLineReference, ReferenceCommand } from '#src/shared/model/command-line-reference.ts';
import { codeBlock, frontMatter, type GeneratedPage, inlineCode, mdxText, pageText, table, tableCell } from '#src/shared/model/markdown.ts';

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
