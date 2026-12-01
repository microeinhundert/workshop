import { Schema } from 'effect';

/**
 * The fields an issue in progress must have, each switched on or off: an owner (`owner`, and for an epic or another
 * parent `epicOwner`), a description, an estimate and an active sprint.
 */
const RequirementsSchema = Schema.Struct({
  description: Schema.Boolean.pipe(Schema.optionalKey),
  epicOwner: Schema.Boolean.pipe(Schema.optionalKey),
  estimate: Schema.Boolean.pipe(Schema.optionalKey),
  owner: Schema.Boolean.pipe(Schema.optionalKey),
  sprint: Schema.Boolean.pipe(Schema.optionalKey),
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
    })
    .pipe(Schema.optionalKey),
});

/**
 * The required fields of every project and of single projects.
 */
export type RequiredFields = typeof RequiredFieldsSchema.Type;

/**
 * The options of the tracker-fields check (P16): the required fields, `overrideFile`, a user-level JSON file of the
 * same form (`~/` is the home folder) deep-merged on top, so a person may switch a field off for themselves, and
 * `issueKeyFields`, the field of an MCP write tool's input that names the issue it wrote, by tool name or a prefix
 * ending in `*` (`{ "mcp__linear__*": "id" }`; the most specific entry wins, `issueIdOrKey`, Atlassian's, without one).
 */
export const TrackerFieldsOptionsSchema = Schema.Struct({
  ...RequiredFieldsSchema.fields,
  issueKeyFields: Schema.Record(Schema.String, Schema.NonEmptyString)
    .annotate({
      description: 'The field of an MCP write tool\'s input that names the issue it wrote, by tool name or a prefix ending in `*` (`{ "mcp__linear__*": "id" }`); the most specific entry wins, `issueIdOrKey` without one.',
    })
    .pipe(Schema.optionalKey),
  overrideFile: Schema.NonEmptyString.annotate({
    description: 'A user-level JSON file of the same form (`~/` is the home folder) deep-merged on top, so a person may switch a field off for themselves.',
  }).pipe(Schema.optionalKey),
});

/**
 * The options of the tracker-fields check.
 */
export type TrackerFieldsOptions = typeof TrackerFieldsOptionsSchema.Type;
