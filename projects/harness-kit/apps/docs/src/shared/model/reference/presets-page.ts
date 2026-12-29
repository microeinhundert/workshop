import { codeBlock, frontMatter, type GeneratedPage, inlineCode, mdxText, pageText } from '@microeinhundert/docs/generators';
import { Array, Effect, Option, pipe } from 'effect';

import type { HarnessKitReference, ReferenceFindingReader, ReferenceFormatterPreset, ReferenceLinterPreset, ReferencePermissionPreset } from '#src/shared/model/harness-kit-reference.ts';

/**
 * A fact about a preset, as a line of its section.
 */
interface PresetFact {
  readonly label: string;
  /**
   * What the line says as Markdown, none where it does not apply to the preset, which then has no such line.
   */
  readonly value: Option.Option<string>;
}

/**
 * A list of names, the given word between them; none for an empty list.
 */
const namesText = (names: readonly string[], between: string) => {
  return pipe(names, Option.liftPredicate(Array.isReadonlyArrayNonEmpty), Option.map(Array.map(inlineCode)), Option.map(Array.join(between)));
};

/**
 * A sentence of the kit's code; none for one a preset lacks.
 */
const sentenceText = (sentence: null | string) => {
  return Option.map(Option.fromNullOr(sentence), mdxText);
};

/**
 * What a preset's command runs behind and the file that puts it there.
 */
const prefixText = (wrapIf: ReferenceFormatterPreset['wrapIf']) => {
  return Option.map(Option.fromNullOr(wrapIf), ({ file, prefix }) => {
    return `${inlineCode(Array.join(prefix, ' '))} with a ${inlineCode(file)}`;
  });
};

/**
 * The section of a formatter or linter preset: its name as a heading, its command on a line of its own, which a table
 * has no room for, and the facts that apply to it. The command holds placeholders and no shell syntax, so it is plain
 * text, as a command's usage is.
 */
const toolSection = ({ name, run }: ReferenceFormatterPreset, facts: readonly PresetFact[]) => {
  const lines = Array.map(facts, ({ label, value }) => {
    return Option.map(value, (text) => {
      return `- **${label}**: ${text}`;
    });
  });

  return Array.join([`### ${inlineCode(name)}`, codeBlock('text', Array.join(run, ' ')), Array.join(Array.getSomes(lines), '\n')], '\n\n');
};

/**
 * What the files a preset takes, its prefix and its hint are called, on a formatter and a linter alike.
 */
const toolFacts = (tool: ReferenceFormatterPreset) => {
  const files: PresetFact = {
    label: 'Files',
    value: namesText(tool.globs, ', '),
  };

  const prefix: PresetFact = {
    label: 'Runs behind',
    value: prefixText(tool.wrapIf),
  };

  const markers: PresetFact = {
    label: 'Only with',
    value: namesText(tool.whenFiles, ' or '),
  };

  const hint: PresetFact = {
    label: 'When missing',
    value: sentenceText(tool.missingHint),
  };

  return {
    files,
    hint,
    markers,
    prefix,
  };
};

/**
 * A formatter preset's section.
 */
const formatterSection = (formatter: ReferenceFormatterPreset) => {
  const { files, hint, markers, prefix } = toolFacts(formatter);

  return toolSection(formatter, [files, prefix, markers, hint]);
};

/**
 * What "Only with" and "When missing" say of a preset, which the section of the formatters and that of the linters
 * explain before the first one.
 */
const TOOL_FACTS_TEXT = `A preset does not run where the folder holds none of the files under "Only with". The agent reads "When missing" when the program is not installed, ${inlineCode('{install}')} as your package manager's install command.`;

/**
 * The counterpart of "Only with" for the formatter presets that need no file though their tool can be configured. Each
 * tool also reads its configuration from a file whose presence says nothing (`package.json`, `pyproject.toml`).
 */
const UNMARKED_FORMATTERS_TEXT = `${inlineCode('prettier')} and ${inlineCode('ruff')} have no "Only with": each runs wherever its tool is installed, and formats with the tool's defaults where your project has no configuration for it. An entry's ${inlineCode('whenFile')} keeps one to configured projects.`;

/**
 * The formatter presets' section: what `format-on-edit` runs for each.
 */
const formattersSection = (reference: HarnessKitReference) => {
  const intro = `${inlineCode("{ use: 'format-on-edit', id: '…', options: { formatters: [{ preset: '…' }] } }")} runs the first formatter whose files take the edited file; ${inlineCode('{file}')} stands for it.`;

  return Array.join(['## Formatter presets', intro, TOOL_FACTS_TEXT, UNMARKED_FORMATTERS_TEXT, ...Array.map(reference.presets.formatter, formatterSection)], '\n\n');
};

/**
 * A linter preset's section: what a formatter's says, what runs it again after it passed, what it needs of the project,
 * the shape its findings have and the exit codes that say it has some.
 */
const linterSection = (linter: ReferenceLinterPreset) => {
  const { files, hint, markers, prefix } = toolFacts(linter);

  return toolSection(linter, [
    files,
    {
      label: 'Runs again on',
      value: namesText(linter.rerunOn, ', '),
    },
    prefix,
    markers,
    {
      label: 'Needs',
      value: sentenceText(linter.needs),
    },
    {
      label: 'Finding shape',
      value: Option.map(Option.fromNullOr(linter.findings), inlineCode),
    },
    {
      label: 'Exits with findings',
      value: pipe(
        Option.fromNullOr(linter.findingsExitCodes),
        Option.flatMap((codes) => {
          return namesText(Array.map(codes, String), ' or ');
        }),
      ),
    },
    hint,
  ]);
};

/**
 * The linter presets' section: what `lint-on-stop` runs for each.
 */
const lintersSection = (reference: HarnessKitReference) => {
  const intro = `${inlineCode("{ use: 'lint-on-stop', id: '…', options: { linters: [{ preset: '…' }] } }")} runs each linter on the changed files it takes; ${inlineCode('{files}')} stands for them.`;
  const rerunText = 'A linter that passed runs again in the same session once a file it takes changed, or one under "Runs again on", which it reads without being given it.';
  const needsText = 'The kit does not look for what a linter "Needs", and runs it where that is missing too.';

  const exitText =
    'A linter fails with the exit codes under "Exits with findings" and passes with 0. Any other code says that it could not run, and the agent is told to make it run instead of fixing the files. Some tools end with the same code for a wrong configuration as for a finding; the agent then reads the tool\'s own words as findings.';

  return Array.join(['## Linter presets', intro, TOOL_FACTS_TEXT, `${rerunText} ${needsText}`, exitText, ...Array.map(reference.presets.linter, linterSection)], '\n\n');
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
 * What reads a finding shape, as a sentence of the finding shapes' list.
 */
const findingReaderLine = ({ name, shows }: ReferenceFindingReader) => {
  return `- ${inlineCode(name)} ${mdxText(shows)}`;
};

/**
 * The finding shapes' section: how `lint-on-stop` shows the output of a linter that names each.
 */
const findingsSection = (reference: HarnessKitReference) => {
  const intro = `A linter of ${inlineCode('lint-on-stop')} names one of these in ${inlineCode('findings')} to say how it prints what it finds. Without it the agent reads every line.`;

  return Array.join(['## Finding shapes', intro, Array.join(Array.map(reference.findingReaders, findingReaderLine), '\n')], '\n\n');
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
