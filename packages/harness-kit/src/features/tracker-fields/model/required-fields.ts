import { Array, Function, Option, pipe, Predicate, Record, Result, Schema, String, Struct } from 'effect';

import { issueKeyProject } from '#src/features/tracker/model/issue-key.ts';
import { type IssueDetails, type Sprint, SprintSchema } from '#src/features/tracker/model/tracker-records.ts';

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
type Requirements = typeof RequirementsSchema.Type;

/**
 * The required fields of every project (`defaults`, every field on unless switched off) and of single tracker projects
 * (`projects`, by their key prefix, on top of the defaults).
 */
export const RequiredFieldsSchema = Schema.Struct({
  defaults: RequirementsSchema.pipe(Schema.optionalKey),
  projects: Schema.Record(Schema.String, RequirementsSchema).pipe(Schema.optionalKey),
});

/**
 * The required fields of every project and of single projects.
 */
export type RequiredFields = typeof RequiredFieldsSchema.Type;

/**
 * The options of the tracker-fields check (P16): the required fields, and `overrideFile`, a user-level JSON file of the
 * same form (`~/` is the home folder) deep-merged on top, so a person may switch a field off for themselves.
 */
export const TrackerFieldsOptionsSchema = Schema.Struct({
  ...RequiredFieldsSchema.fields,
  overrideFile: Schema.NonEmptyString.pipe(Schema.optionalKey),
});

/**
 * The options of the tracker-fields check.
 */
export type TrackerFieldsOptions = typeof TrackerFieldsOptionsSchema.Type;

/**
 * Reads an override file's required fields.
 */
export const decodeRequiredFields = Schema.decodeEffect(Schema.fromJsonString(RequiredFieldsSchema));

/**
 * A field an issue lacks.
 */
export type Gap = 'description' | 'estimate' | 'owner' | 'sprint';

/**
 * The fields the check asks the tracker for besides the ones `get_issue` always reads.
 */
export const CHECKED_FIELDS = ['estimate', 'sprint', 'subtasks'];

/**
 * Reads the sprints of an issue's `sprint` field.
 */
const decodeSprints = Schema.decodeUnknownOption(Schema.Array(SprintSchema));

/**
 * Reads the keys of an issue's `subtasks` field.
 */
const decodeKeys = Schema.decodeUnknownOption(Schema.Array(Schema.String));

/**
 * The required fields with an override deep-merged on top: each field of the defaults and of each project replaced
 * where the override sets it.
 */
export const mergedFields = (base: RequiredFields, override: RequiredFields): RequiredFields => {
  const projects = Record.union(base.projects ?? {}, override.projects ?? {}, Struct.assign);

  return {
    defaults: Struct.assign(base.defaults ?? {}, override.defaults ?? {}),
    projects,
  };
};

/**
 * Whether a field is required of a project: switched on unless its project or the defaults switch it off.
 */
const requires = (fields: RequiredFields, project: string, field: keyof Requirements) => {
  const own: Requirements = pipe(Option.fromUndefinedOr(fields.projects), Option.flatMap(Record.get(project)), Option.getOrElse(Function.constant({})));

  return own[field] ?? fields.defaults?.[field] ?? true;
};

/**
 * The value of a field the check asked for, if the tracker gave one.
 */
const fieldValue = (issue: IssueDetails, name: string) => {
  return pipe(Option.fromUndefinedOr(issue.fields), Option.flatMap(Record.get(name)), Option.filter(Predicate.isNotNull));
};

/**
 * Whether an issue is in an active sprint.
 */
const inActiveSprint = (issue: IssueDetails) => {
  const sprints = pipe(fieldValue(issue, 'sprint'), Option.flatMap(decodeSprints), Option.getOrElse(Array.empty<Sprint>));

  return Array.some(sprints, (sprint) => {
    return sprint.state === 'active';
  });
};

/**
 * The level of an issue in the hierarchy: 0 for a plain issue (and one of no type), above for a parent such as an
 * epic, below for a sub-task.
 */
const levelOf = (issue: IssueDetails) => {
  return Option.match(issue.type, {
    onNone: Function.constant(0),
    onSome: (type) => {
      return type.level;
    },
  });
};

/**
 * Whether an issue's estimate is the sum of its children's: it sits above plain issues, has sub-tasks or is a parent.
 */
const isParent = (issue: IssueDetails, parents: readonly string[]) => {
  const subtasks = pipe(fieldValue(issue, 'subtasks'), Option.flatMap(decodeKeys), Option.getOrElse(Array.empty<string>));

  return Array.some([levelOf(issue) > 0, Array.isReadonlyArrayNonEmpty(subtasks), Array.contains(parents, issue.key)], Function.identity);
};

/**
 * Whether an issue lacks its owner: none is assigned, an owner is required, and for an issue above plain ones an
 * epic owner too.
 */
const lacksOwner = (issue: IssueDetails, fields: RequiredFields, project: string) => {
  const ownerRequired = levelOf(issue) <= 0 ? requires(fields, project, 'owner') : requires(fields, project, 'owner') && requires(fields, project, 'epicOwner');

  return Option.isNone(issue.assignee) && ownerRequired;
};

/**
 * Whether an issue lacks its estimate: none is set, one is required, and the issue is no parent.
 */
const lacksEstimate = (issue: IssueDetails, fields: RequiredFields, parents: readonly string[]) => {
  const required = requires(fields, issueKeyProject(issue.key), 'estimate');

  if (!required || isParent(issue, parents)) {
    return false;
  }

  return Option.isNone(fieldValue(issue, 'estimate'));
};

/**
 * Whether an issue lacks its sprint: a plain issue (level 0) that must be in a sprint and is in no active one.
 */
const lacksSprint = (issue: IssueDetails, fields: RequiredFields) => {
  if (levelOf(issue) !== 0) {
    return false;
  }

  return requires(fields, issueKeyProject(issue.key), 'sprint') && !inActiveSprint(issue);
};

/**
 * The fields an issue lacks, given which issues are parents: only an issue in progress is held to them; an epic needs
 * an owner only with `epicOwner`, a parent no estimate, and only a plain issue (level 0) a sprint.
 */
export const issueGaps = (issue: IssueDetails, fields: RequiredFields, parents: readonly string[]): readonly Gap[] => {
  if (issue.status.category !== 'in_progress') {
    return [];
  }

  const project = issueKeyProject(issue.key);
  const description = String.isEmpty(String.trim(issue.descriptionMd)) && requires(fields, project, 'description');

  const gaps: readonly (readonly [Gap, boolean])[] = [
    ['owner', lacksOwner(issue, fields, project)],
    ['description', description],
    ['estimate', lacksEstimate(issue, fields, parents)],
    ['sprint', lacksSprint(issue, fields)],
  ];

  return Array.filterMap(gaps, ([gap, missing]) => {
    if (!missing) {
      return Result.failVoid;
    }

    return Result.succeed(gap);
  });
};
