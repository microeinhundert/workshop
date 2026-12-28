import { codeBlock, frontMatter, type GeneratedPage, inlineCode, pageText, table, tableCell } from '@microeinhundert/docs/generators';
import { Array, Effect, Predicate } from 'effect';

import type { HarnessKitReference, ReferenceFindingReader, ReferenceFormatterPreset, ReferenceLinterPreset, ReferencePermissionPreset } from '#src/shared/model/harness-kit-reference.ts';

/**
 * A value a preset may lack, as a table cell.
 */
const optionalCell = (value: null | string) => {
  if (Predicate.isNull(value)) {
    return '—';
  }

  return inlineCode(value);
};

/**
 * A list of names as a table cell, the given word between them.
 */
const namesCell = (names: readonly string[], between: string) => {
  return tableCell(Array.join(Array.map(names, inlineCode), between));
};

/**
 * What a preset's command runs behind and the file that puts it there, as a table cell.
 */
const prefixCell = (wrapIf: ReferenceFormatterPreset['wrapIf']) => {
  if (Predicate.isNull(wrapIf)) {
    return '—';
  }

  return `${inlineCode(Array.join(wrapIf.prefix, ' '))} with a ${inlineCode(wrapIf.file)}`;
};

/**
 * The heads of the columns {@link toolCells} fills after the preset's name.
 */
const TOOL_HEADS = ['Files', 'Command', 'Runs behind', 'Only with'];

/**
 * The cells the table of the formatters and the table of the linters begin with.
 */
const toolCells = (tool: ReferenceFormatterPreset) => {
  return [inlineCode(tool.name), namesCell(tool.globs, ', '), inlineCode(Array.join(tool.run, ' ')), prefixCell(tool.wrapIf), namesCell(tool.whenFiles, ' or ')];
};

/**
 * A formatter preset as a row of the formatter table.
 */
const formatterRow = (formatter: ReferenceFormatterPreset) => {
  return [...toolCells(formatter), tableCell(formatter.missingHint ?? '')];
};

/**
 * The formatter presets' section: what `format-on-edit` runs for each.
 */
const formattersSection = (reference: HarnessKitReference) => {
  const intro = `${inlineCode("{ use: 'format-on-edit', id: '…', options: { formatters: [{ preset: '…' }] } }")} runs the first formatter whose files take the edited file; ${inlineCode('{file}')} stands for it.`;

  return Array.join(['## Formatter presets', intro, table(['Formatter', ...TOOL_HEADS, 'When missing'], Array.map(reference.presets.formatter, formatterRow))], '\n\n');
};

/**
 * A linter preset as a row of the linter table.
 */
const linterRow = (linter: ReferenceLinterPreset) => {
  return [...toolCells(linter), optionalCell(linter.findings), tableCell(linter.missingHint ?? '')];
};

/**
 * What runs a linter preset again after it passed, as a row of a table of its own: one more column of globs makes the
 * linter table wider than its page.
 */
const rerunRow = (linter: ReferenceLinterPreset) => {
  return [inlineCode(linter.name), namesCell(linter.rerunOn, ', ')];
};

/**
 * What a linter preset needs of the project, as the rows of a table of its own: none for one that needs nothing more
 * than the linter table says.
 */
const needRows = ({ name, needs }: ReferenceLinterPreset) => {
  if (Predicate.isNull(needs)) {
    return [];
  }

  return [[inlineCode(name), tableCell(needs)]];
};

/**
 * The linter presets' section: what `lint-on-stop` runs for each, what some need of the project, and what runs each
 * again.
 */
const lintersSection = (reference: HarnessKitReference) => {
  const intro = `${inlineCode("{ use: 'lint-on-stop', id: '…', options: { linters: [{ preset: '…' }] } }")} runs each linter on the changed files it takes; ${inlineCode('{files}')} stands for them.`;

  const linters = table(['Linter', ...TOOL_HEADS, 'Finding shape', 'When missing'], Array.map(reference.presets.linter, linterRow));
  const needsIntro = 'Some linters need more than the files under "Only with". The kit does not look for it, and runs the linter where it is missing too:';
  const needs = table(['Linter', 'What the project needs'], Array.flatMap(reference.presets.linter, needRows));
  const rerunIntro = 'A linter that passed runs again in the same session once a file it takes changed, or a file it reads without being given it:';
  const reruns = table(['Linter', 'Also runs again on'], Array.map(reference.presets.linter, rerunRow));

  return Array.join(['## Linter presets', intro, linters, needsIntro, needs, rerunIntro, reruns], '\n\n');
};

/**
 * A permission preset's section: its name as a heading, and the rules it holds as an array a configuration spreads
 * into `permissions.deny`.
 */
const permissionSection = (preset: ReferencePermissionPreset) => {
  const rules = Array.join(
    Array.map(preset.rules, (rule) => {
      return `  '${rule}',`;
    }),
    '\n',
  );

  return `### ${inlineCode(preset.name)}\n\n${inlineCode(`permissions: { deny: [...${preset.name}] }`)} writes these rules:\n\n${codeBlock('ts', `[\n${rules}\n]`)}`;
};

/**
 * The permission presets' section: for each preset, the rules it holds.
 */
const permissionsSection = (reference: HarnessKitReference) => {
  const intro = `${inlineCode('@microeinhundert/harness-kit')} exports each preset below as a list of permission rules. A configuration spreads it into ${inlineCode('permissions.deny')} (or ${inlineCode('ask')}), and ${inlineCode('harness-kit settings sync')} writes the rules into ${inlineCode('.claude/settings.json')}. A Bash rule matches the command's text only: ${inlineCode("sh -c 'git clean -fd'")} does not match ${inlineCode('Bash(git clean *)')}, so the sandbox, branch protection and CI cover what a rule cannot.`;

  return Array.join(['## Permission presets', intro, ...Array.map(reference.presets.permissions, permissionSection)], '\n\n');
};

/**
 * What reads a finding shape, as a row of the finding shapes' table.
 */
const findingReaderRow = ({ name, shows }: ReferenceFindingReader) => {
  return [inlineCode(name), tableCell(shows)];
};

/**
 * The finding shapes' section: how `lint-on-stop` shows the output of a linter that names each.
 */
const findingsSection = (reference: HarnessKitReference) => {
  const intro = `A linter of ${inlineCode('lint-on-stop')} names one of these in ${inlineCode('findings')} to say how it prints what it finds. Without it the agent reads every line.`;

  return Array.join(['## Finding shapes', intro, table(['Finding shape', 'What it does'], Array.map(reference.findingReaders, findingReaderRow))], '\n\n');
};

/**
 * The presets reference: the permission rules a configuration spreads into its `permissions`, the formatters of
 * `format-on-edit`, and the linters and finding shapes of `lint-on-stop`.
 */
export const presetsPage = Effect.fn('presetsPage')(function* (reference: HarnessKitReference) {
  const header = yield* frontMatter('Presets', "The kit's ready-made configuration values, generated from its code: permission rules, formatters, linters and finding shapes.");

  const page: GeneratedPage = {
    file: 'reference/presets.mdx',
    text: pageText(header, [permissionsSection(reference), formattersSection(reference), lintersSection(reference), findingsSection(reference)]),
  };

  return page;
});
