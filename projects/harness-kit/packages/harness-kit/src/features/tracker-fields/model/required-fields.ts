import { Array, Function, Option, pipe, Predicate, Record, Result, Schema, String, Struct } from 'effect';

import { type RequiredFields, RequiredFieldsSchema, type Requirements } from '#src/features/tracker-fields/model/tracker-fields-options.ts';
import { issueKeyProject } from '#src/features/tracker/model/issue-key.ts';
import { type IssueDetails, type Sprint, SprintSchema } from '#src/features/tracker/model/tracker-records.ts';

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
 * The required fields with an override deep-merged on top: each field of
 * the defaults and of each project replaced where the override sets it.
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
const isInActiveSprint = (issue: IssueDetails) => {
  const sprints = pipe(fieldValue(issue, 'sprint'), Option.flatMap(decodeSprints), Option.getOrElse(Array.empty<Sprint>));

  return Array.some(sprints, (sprint) => {
    return sprint.state === 'active';
  });
};

/**
 * The level of an issue in the hierarchy: 0 for a plain issue (and one
 * of no type), above for a parent such as an epic, below for a sub-task.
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
 * Whether an issue lacks its owner: none is assigned, an owner is
 * required, and for an issue above plain ones an epic owner too.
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

  return requires(fields, issueKeyProject(issue.key), 'sprint') && !isInActiveSprint(issue);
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
