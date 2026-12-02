import { frontMatter, type GeneratedPage, inlineCode, jsonBlock, pageText, table, tableCell } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Array, Effect, Predicate } from 'effect';

import type { HarnessKitReference, ReferenceFormatterPreset } from '#src/shared/model/harness-kit-reference.ts';

/**
 * A formatter preset as a row of the formatter table.
 */
const formatterRow = (formatter: ReferenceFormatterPreset) => {
  return [
    inlineCode(formatter.name),
    tableCell(Array.join(Array.map(formatter.globs, inlineCode), ', ')),
    inlineCode(Array.join(formatter.run, ' ')),
    Predicate.isNull(formatter.whenFile) ? '—' : inlineCode(formatter.whenFile),
    tableCell(formatter.missingHint ?? ''),
  ];
};

/**
 * The command presets' section: the tables each preset of `command-policy` gives, as a configuration writes them.
 */
const commandSection = Effect.fn('commandSection')(function* (reference: HarnessKitReference) {
  const presets = yield* Effect.forEach(
    reference.presets.command,
    Effect.fnUntraced(function* (preset) {
      const tables = yield* jsonBlock(preset.tables);

      return `### ${inlineCode(preset.name)}\n\n${tables}`;
    }),
    {
      concurrency: 1,
    },
  );

  const intro = `${inlineCode("{ use: 'command-policy', id: '…', options: { preset: '…' } }")} guards a command line with a preset's tables; a field written beside ${inlineCode('preset')} replaces the preset's. ${inlineCode('package-manager')} refuses the commands of every package manager but the project's own.`;

  return Array.join(['## Command presets', intro, ...presets], '\n\n');
});

/**
 * The presets reference: the command tables of `command-policy`, the formatters of `format-on-edit` and the git
 * conventions a configuration spreads into its `policies`.
 */
export const presetsPage = Effect.fn('presetsPage')(function* (reference: HarnessKitReference) {
  const header = yield* frontMatter('Presets', "The kit's ready-made configuration values, generated from its code: command tables, formatters and the git conventions.");
  const commands = yield* commandSection(reference);
  const conventions = yield* jsonBlock(reference.presets.gitConventions);

  const formatters = table(['Formatter', 'Files', 'Command', 'Only with', 'When missing'], Array.map(reference.presets.formatter, formatterRow));

  const page: GeneratedPage = {
    file: 'reference/presets.mdx',
    text: pageText(header, [
      commands,
      `## Formatter presets\n\n${inlineCode("{ use: 'format-on-edit', id: '…', options: { formatters: [{ preset: '…' }] } }")} runs the first formatter whose files take the edited file; ${inlineCode('{file}')} stands for it.\n\n${formatters}`,
      `## Git conventions\n\n${inlineCode('GIT_CONVENTIONS')}, exported by ${inlineCode('@microeinhundert/harness-kit')}, is a list of entries a configuration spreads into its ${inlineCode('policies')}. An id names one entry of a file, so a configuration changes an entry by mapping over the list, or filters it out and writes its own.\n\n${conventions}`,
    ]),
  };

  return page;
});
