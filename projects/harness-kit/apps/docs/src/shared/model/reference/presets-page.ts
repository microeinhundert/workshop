import { frontMatter, type GeneratedPage, inlineCode, pageText, table, tableCell } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Array, Effect, Function, Option, Predicate } from 'effect';

import type { HarnessKitReference, ReferenceFormatterPreset } from '#src/shared/model/harness-kit-reference.ts';
import { policyEntriesBlock } from '#src/shared/model/reference/config-code.ts';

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
 * The name of the constructor the command presets configure.
 */
const COMMAND_POLICY = 'command-policy';

/**
 * The options Schema of `command-policy`, which a command table is written in; `{}` when the kit has no such Policy.
 */
const commandOptions = (reference: HarnessKitReference) => {
  return Option.match(
    Array.findFirst(reference.policies, (policy) => {
      return policy.name === COMMAND_POLICY;
    }),
    {
      onNone: Function.constant({}),
      onSome: (policy) => {
        return policy.options;
      },
    },
  );
};

/**
 * The command presets' section: for each preset of `command-policy`, the entries its tables stand for, as a
 * configuration would write them without the preset, each option with its description as a comment.
 */
const commandSection = (reference: HarnessKitReference) => {
  const options = commandOptions(reference);

  const presets = Array.map(reference.presets.command, (preset) => {
    const entries = Array.map(preset.tables, (tableOptions, index) => {
      return {
        id: index === 0 ? preset.name : `${preset.name}-${index + 1}`,
        options: tableOptions,
        use: COMMAND_POLICY,
      };
    });

    return `### ${inlineCode(preset.name)}\n\n${inlineCode(`{ use: '${COMMAND_POLICY}', id: '${preset.name}', options: { preset: '${preset.name}' } }`)} stands for:\n\n${policyEntriesBlock(
      reference,
      {
        entries,
        options,
      },
      'omitted',
    )}`;
  });

  const intro = `${inlineCode("{ use: 'command-policy', id: '…', options: { preset: '…' } }")} guards a command line with a preset's tables; a field written beside ${inlineCode('preset')} replaces the preset's. Each preset below is shown as the entries it stands for, one a table, every option with a comment saying what it does. ${inlineCode('package-manager')} refuses the commands of every package manager but the project's own.`;

  return Array.join(['## Command presets', intro, ...presets], '\n\n');
};

/**
 * The presets reference: the command tables of `command-policy`, the formatters of `format-on-edit` and the git
 * conventions a configuration spreads into its `policies`.
 */
export const presetsPage = Effect.fn('presetsPage')(function* (reference: HarnessKitReference) {
  const header = yield* frontMatter('Presets', "The kit's ready-made configuration values, generated from its code: command tables, formatters and the git conventions.");
  const commands = commandSection(reference);

  const conventions = policyEntriesBlock(
    reference,
    {
      entries: reference.presets.gitConventions,
      options: {},
    },
    'omitted',
  );

  const formatters = table(['Formatter', 'Files', 'Command', 'Only with', 'When missing'], Array.map(reference.presets.formatter, formatterRow));

  const page: GeneratedPage = {
    file: 'reference/presets.mdx',
    text: pageText(header, [
      commands,
      `## Formatter presets\n\n${inlineCode("{ use: 'format-on-edit', id: '…', options: { formatters: [{ preset: '…' }] } }")} runs the first formatter whose files take the edited file; ${inlineCode('{file}')} stands for it.\n\n${formatters}`,
      `## Git conventions\n\n${inlineCode('GIT_CONVENTIONS')}, exported by ${inlineCode('@microeinhundert/harness-kit')}, is a list of entries a configuration spreads into its ${inlineCode('policies')}. An id names one entry of a file, so a configuration changes an entry by mapping over the list, or filters it out and writes its own. Spreading it writes these entries:\n\n${conventions}`,
    ]),
  };

  return page;
});
