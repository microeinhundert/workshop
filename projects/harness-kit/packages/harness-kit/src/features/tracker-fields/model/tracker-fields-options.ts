import { Schema } from 'effect';

/**
 * The fields an issue in progress must have, each switched on or off: an owner (`owner`, and for an epic or another
 * parent `epicOwner`), a description, an estimate and an active sprint.
 */
const RequirementsSchema = Schema.Struct({
  description: Schema.Boolean.annotate({
    description: 'Whether an issue in progress must have a description.',
  }).pipe(Schema.optionalKey),
  epicOwner: Schema.Boolean.annotate({
    description: 'Whether an epic or another parent issue in progress must have an owner.',
  }).pipe(Schema.optionalKey),
  estimate: Schema.Boolean.annotate({
    description: 'Whether an issue in progress must have an estimate.',
  }).pipe(Schema.optionalKey),
  owner: Schema.Boolean.annotate({
    description: 'Whether an issue in progress must have an owner.',
  }).pipe(Schema.optionalKey),
  sprint: Schema.Boolean.annotate({
    description: 'Whether an issue in progress must be in an active sprint.',
  }).pipe(Schema.optionalKey),
});

/**
 * The fields an issue must have, as written: any of them may be left out.
 */
export type Requirements = typeof RequirementsSchema.Type;

/**
 * The required fields of every project (`defaults`, every field on unless switched off) and of single tracker projects
 * (`projects`, by their key prefix, on top of the defaults).
 */
export const RequiredFieldsSchema = Schema.Struct({
  defaults: RequirementsSchema.annotate({
    description: 'The fields every project requires of an issue in progress (owner, description, estimate, sprint), each on unless switched off.',
  }).pipe(Schema.optionalKey),
  projects: Schema.Record(Schema.String, RequirementsSchema)
    .annotate({
      description: 'The fields single tracker projects require, by their key prefix, on top of the defaults.',
      examples: [
        {
          OPS: {
            estimate: false,
          },
        },
      ],
    })
    .pipe(Schema.optionalKey),
});

/**
 * The required fields of every project and of single projects.
 */
export type RequiredFields = typeof RequiredFieldsSchema.Type;

/**
 * The options of the tracker-fields check (P16), as a configuration writes them. Each option's meaning and default are
 * on the option itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and
 * the docs site's option tables render.
 */
export const TrackerFieldsOptionsSchema = Schema.Struct({
  ...RequiredFieldsSchema.fields,
  issueKeyFields: Schema.Record(
    Schema.String,
    Schema.NonEmptyString.annotate({
      examples: ['id'],
    }),
  )
    .annotate({
      description:
        'The field of an MCP write tool\'s input that names the issue it wrote, by tool name or a name with `*` for any run of characters (`{ "mcp__linear__*": "id", "mcp__*__updateIssue": "id" }`); the most specific entry wins, `issueIdOrKey` without one.',
      examples: [
        {
          'mcp__linear__*': 'id',
        },
      ],
    })
    .pipe(Schema.optionalKey),
  overrideFile: Schema.NonEmptyString.annotate({
    description: 'A user-level JSON file of the same form (`~/` is the home folder) deep-merged on top, so a person may switch a field off for themselves.',
    examples: ['~/.config/harness/tracker-fields.json'],
  }).pipe(Schema.optionalKey),
});

/**
 * The options of the tracker-fields check.
 */
export type TrackerFieldsOptions = typeof TrackerFieldsOptionsSchema.Type;
