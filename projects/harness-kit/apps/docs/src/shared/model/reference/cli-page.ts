import { codeBlock, frontMatter, type GeneratedPage, inlineCode, mdxText, pageText, table, tableCell } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Array, Effect } from 'effect';

import type { HarnessKitReference, ReferenceCommand, ReferenceFlag } from '#src/shared/model/harness-kit-reference.ts';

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
 * The CLI reference: every command of `harness-kit`'s `effect/cli` tree, each with its own flags and arguments, and
 * the global flags every command takes.
 */
export const cliPage = Effect.fn('cliPage')(function* (reference: HarnessKitReference) {
  const header = yield* frontMatter('Command line', "Every command of harness-kit, generated from the kit's effect/cli command tree.");

  const page: GeneratedPage = {
    file: 'reference/cli.mdx',
    text: pageText(header, [`## Global flags\n\nEvery command takes these flags.\n\n${flagTable(reference.globalFlags)}`, ...Array.map(reference.commands, commandSection)]),
  };

  return page;
});
