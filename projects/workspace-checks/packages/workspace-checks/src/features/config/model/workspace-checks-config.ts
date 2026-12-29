// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { CheckIdSchema, CheckSchema } from '#src/features/check/model/check.ts';
import { LayoutSchema, NamesSchema, NamingSchema, ProjectFilesSchema } from '#src/features/config/model/repository-description.ts';

/**
 * The name a Check constructor is known by in a configuration entry's `use`.
 */
export const CheckConstructorNameSchema = Schema.NonEmptyString.annotate({
  description: 'The name of the Check constructor that builds the Check.',
  examples: ['broken-link'],
}).pipe(Schema.brand('CheckConstructorName'));

/**
 * The name of a Check constructor.
 */
export type CheckConstructorName = typeof CheckConstructorNameSchema.Type;

/**
 * A configuration entry that builds a Check with a constructor, as data a JSON configuration can hold too.
 */
export const CheckEntrySchema = Schema.Struct({
  hint: Schema.NonEmptyString.annotate({
    description:
      "Text that replaces the fix of every Violation of the entry's Check, so that the Violation teaches your own procedure; the message stays the Check's own. It may hold `{subject}` (the Violation's subject), `{entry}` (the entry's id), `{config}` (the configuration file the run loaded, relative to the repository root) and `{fix}` (the Check's own fix); any other placeholder fails the configuration.",
    examples: ['Ask in #platform before adding a consumption point.', '{fix} Or ask in #platform before listing {subject} in {config}.'],
  }).pipe(Schema.optionalKey),
  id: CheckIdSchema,
  options: Schema.Json.annotate({
    description: "The constructor's options, which it decodes.",
  }).pipe(Schema.optionalKey),
  ruleDoc: Schema.NonEmptyString.annotate({
    description: "A document every Violation of the entry's Check names after its fix, such as the page that explains the rule.",
    examples: ['docs/structure.md'],
  }).pipe(Schema.optionalKey),
  use: CheckConstructorNameSchema,
}).annotate({
  examples: [
    {
      id: CheckIdSchema.make('links'),
      use: CheckConstructorNameSchema.make('broken-link'),
    },
  ],
});

/**
 * A configuration entry that names a constructor.
 */
export type CheckEntry = typeof CheckEntrySchema.Type;

/**
 * One configuration entry: a constructor's entry or a Check written in code.
 */
export const ConfigEntrySchema = Schema.Union([CheckEntrySchema, CheckSchema]);

/**
 * One configuration entry.
 */
export type ConfigEntry = typeof ConfigEntrySchema.Type;

/**
 * Whether a configuration entry names a constructor rather than being a Check written in code.
 */
export const isCheckEntry = Schema.is(CheckEntrySchema);

/**
 * A workspace-checks configuration, the default export of `workspace-checks.config.ts` or the
 * content of `workspace-checks.config.json`. Each top-level field but `checks` and `baseline`
 * replaces the one of the configuration it extends where it is set, and defaults to this
 * repository's layout where no file of the chain sets it; `baseline` is read from the configuration
 * a run loads alone. Any other key is an error, so a misspelt key does not pass unnoticed.
 */
export const WorkspaceChecksConfigSchema = Schema.Struct({
  baseline: Schema.NonEmptyString.annotate({
    description:
      'The path of the baseline, the Violations the repository is known to have, relative to this file; `workspace-checks.baseline.json` at the repository root when absent. Only the configuration a run loads sets it, since the baseline lives in the repository it checks: the baseline of a configuration it extends is ignored.',
    examples: ['workspace-checks.baseline.json'],
  }).pipe(Schema.optionalKey),
  checks: Schema.Array(ConfigEntrySchema).annotate({
    description: 'The Checks that run: entries that name a constructor, and Checks written in code.',
  }),
  extend: Schema.NonEmptyString.annotate({
    description: 'The path of a central configuration, relative to this file, that this one tightens: its Checks all stay, an entry with the id of one of them may only tighten it, and the other entries add Checks.',
    examples: ['./central/workspace-checks.config.json'],
  }).pipe(Schema.optionalKey),
  layout: LayoutSchema.annotate({
    description: 'Where the workspaces sit: the globs of the shared ones and the folder of the projects with the globs inside a project. Replaces the one of the configuration it extends.',
  }).pipe(Schema.optionalKey),
  names: NamesSchema.annotate({
    description: 'The consumption points, the retired names and the repository name with its places. Replaces the one of the configuration it extends.',
  }).pipe(Schema.optionalKey),
  naming: NamingSchema.annotate({
    description: "The packages' scope and the shape of a project's package names. Replaces the one of the configuration it extends.",
  }).pipe(Schema.optionalKey),
  projectFiles: ProjectFilesSchema.annotate({
    description: 'The files every project holds and its glossary with the map that links them. Replaces the one of the configuration it extends.',
  }).pipe(Schema.optionalKey),
});

/**
 * A decoded workspace-checks configuration file.
 */
export type WorkspaceChecksConfig = typeof WorkspaceChecksConfigSchema.Type;

/**
 * A workspace-checks configuration as it is written.
 */
export type WorkspaceChecksConfigInput = typeof WorkspaceChecksConfigSchema.Encoded;
