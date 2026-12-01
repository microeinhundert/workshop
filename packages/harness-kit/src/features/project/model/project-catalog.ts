import { Schema } from 'effect';

import { GateEntrySchema } from '#src/features/gate/model/gate.ts';

/**
 * A text with something besides whitespace in it: a name, a branch pattern.
 */
const NonBlankSchema = Schema.String.check(Schema.isPattern(/\S/u));

/**
 * A list that, where it is written, must hold at least one non-blank text: a deploy branches list.
 */
const NonEmptyListSchema = Schema.NonEmptyArray(NonBlankSchema);

/**
 * A gates list, which must hold at least one gate where it is written: command lines or `{ name, run, exclusive?,
 * timeout? }`.
 */
const GatesListSchema = Schema.NonEmptyArray(GateEntrySchema);

/**
 * A group of projects and what its projects share: the tracker projects their issues live in (`tracker.projects`), the
 * docs space (`docs.space`), the notification channel (`notify.channel`) and the error tracker's project
 * (`errors.project`). Every field is optional.
 */
export const ProjectGroupSchema = Schema.Struct({
  docs: Schema.optionalKey(
    Schema.Struct({
      space: NonBlankSchema,
    }),
  ),
  errors: Schema.optionalKey(
    Schema.Struct({
      project: NonBlankSchema,
    }),
  ),
  notify: Schema.optionalKey(
    Schema.Struct({
      channel: NonBlankSchema,
    }),
  ),
  tracker: Schema.optionalKey(
    Schema.Struct({
      projects: Schema.Array(NonBlankSchema),
    }),
  ),
});

/**
 * A group of projects.
 */
export type ProjectGroup = typeof ProjectGroupSchema.Type;

/**
 * A kind of project and the defaults of its projects: `stack`, `gates` and `deploy_branches`; a `stackless` kind (a
 * tool, say) takes no stack, neither its own default nor a project's.
 */
export const ProjectKindSchema = Schema.Struct({
  deployBranches: Schema.optionalKey(NonEmptyListSchema),
  gates: Schema.optionalKey(GatesListSchema),
  stack: Schema.optionalKey(NonBlankSchema),
  stackless: Schema.optionalKey(Schema.Boolean),
}).pipe(
  Schema.encodeKeys({
    deployBranches: 'deploy_branches',
  }),
);

/**
 * A kind of project.
 */
export type ProjectKind = typeof ProjectKindSchema.Type;

/**
 * A project the catalog lists: its `name`, which a repository's identity is matched against, its `group` and `kind`,
 * and what it sets itself instead of its kind's defaults.
 */
export const ProjectEntrySchema = Schema.Struct({
  deployBranches: Schema.optionalKey(NonEmptyListSchema),
  deprecated: Schema.optionalKey(Schema.Boolean),
  gates: Schema.optionalKey(GatesListSchema),
  group: NonBlankSchema,
  kind: NonBlankSchema,
  name: NonBlankSchema,
  reviewGate: Schema.optionalKey(Schema.Boolean),
  stack: Schema.optionalKey(NonBlankSchema),
}).pipe(
  Schema.encodeKeys({
    deployBranches: 'deploy_branches',
    reviewGate: 'review_gate',
  }),
);

/**
 * A project the catalog lists.
 */
export type ProjectEntry = typeof ProjectEntrySchema.Type;

/**
 * A project catalog, the static map a configuration holds or the JSON file it names: the declared `groups` and `kinds`,
 * the `projects`, and the names `excluded` on purpose. Wire names are snake_case, as `spec.md` §2.4 writes them. A key
 * the schema does not name is a problem, so a misspelt one does not pass unnoticed.
 */
export const ProjectCatalogSchema = Schema.Struct({
  excluded: NonBlankSchema.pipe(Schema.Array, Schema.optionalKey),
  groups: Schema.Record(Schema.String, ProjectGroupSchema),
  kinds: Schema.Record(Schema.String, ProjectKindSchema),
  projects: Schema.Array(ProjectEntrySchema),
});

/**
 * A decoded project catalog.
 */
export type ProjectCatalog = typeof ProjectCatalogSchema.Type;

/**
 * A project catalog as it is written.
 */
export type ProjectCatalogInput = typeof ProjectCatalogSchema.Encoded;

/**
 * Decodes a project catalog, reporting every problem at once and refusing unknown keys.
 */
export const decodeProjectCatalog = Schema.decodeUnknownResult(ProjectCatalogSchema, {
  errors: 'all',
  onExcessProperty: 'error',
});

/**
 * A resolved project, what `ProjectResolver.resolve` returns and what a project source command prints: the entry with
 * its kind's defaults and its group's fields filled in. `stack` is none for a stackless kind; the group's fields are
 * none where the group does not set them.
 */
export const ProjectSchema = Schema.Struct({
  deployBranches: Schema.Array(Schema.String),
  deprecated: Schema.Boolean,
  docs: Schema.Struct({
    space: Schema.OptionFromOptionalNullOr(Schema.String),
  }),
  errors: Schema.Struct({
    project: Schema.OptionFromOptionalNullOr(Schema.String),
  }),
  gates: Schema.Array(GateEntrySchema),
  group: Schema.String,
  kind: Schema.String,
  name: Schema.String,
  notify: Schema.Struct({
    channel: Schema.OptionFromOptionalNullOr(Schema.String),
  }),
  reviewGate: Schema.Boolean,
  stack: Schema.OptionFromOptionalNullOr(Schema.String),
  tracker: Schema.Struct({
    projects: Schema.Array(Schema.String),
  }),
}).pipe(
  Schema.encodeKeys({
    deployBranches: 'deploy_branches',
    reviewGate: 'review_gate',
  }),
);

/**
 * A resolved project.
 */
export type Project = typeof ProjectSchema.Type;
