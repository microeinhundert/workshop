import { frontMatter, type GeneratedPage, inlineCode, pageText, table, tableCell } from '@microeinhundert/docs/shared/model/markdown.ts';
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
 * The presets reference: the formatters of `format-on-edit`, the kit's only presets.
 */
export const presetsPage = Effect.fn('presetsPage')(function* (reference: HarnessKitReference) {
  const header = yield* frontMatter('Presets', "The kit's ready-made configuration values, generated from its code: the formatters of format-on-edit.");
  const formatters = table(['Formatter', 'Files', 'Command', 'Only with', 'When missing'], Array.map(reference.presets.formatter, formatterRow));

  const page: GeneratedPage = {
    file: 'reference/presets.mdx',
    text: pageText(header, [
      `## Formatter presets\n\n${inlineCode("{ use: 'format-on-edit', id: '…', options: { formatters: [{ preset: '…' }] } }")} runs the first formatter whose files take the edited file; ${inlineCode('{file}')} stands for it.\n\n${formatters}`,
    ]),
  };

  return page;
});
