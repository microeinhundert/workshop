import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Match, Option, pipe, Predicate, Record, Schema, Tuple } from 'effect';

import { type AdfNode, adfToMarkdown } from '#src/features/jira/model/adf-markdown.ts';
import type { JiraConfig } from '#src/features/jira/model/jira-config.ts';
import { projectFieldIds } from '#src/features/jira/model/jira-fields.ts';
import type { JiraIssue, JiraIssueLink, JiraStatus } from '#src/features/jira/model/jira-records.ts';
import type { IssueFields } from '#src/features/tracker/model/issue-field-values.ts';
import { issueKeyProject } from '#src/features/tracker/model/issue-key.ts';
import { type IssueDetails, type IssueLink, type IssueStatus, SprintSchema, type StatusCategory } from '#src/features/tracker/model/tracker-records.ts';

/**
 * The fields `get_issue` asks Jira for, before the ones its caller adds.
 */
export const ISSUE_FIELDS = ['summary', 'status', 'issuetype', 'assignee', 'description', 'parent', 'issuelinks'];

/**
 * Where each of Jira's status categories stands in the kit's words.
 */
const STATUS_CATEGORIES = LookupTable.make({
  done: 'done',
  indeterminate: 'in_progress',
  new: 'to_do',
});

/**
 * A Jira status in the kit's words: its name, and its category, `to_do` for a category Jira has not named.
 */
export const issueStatus = (status: JiraStatus): IssueStatus => {
  return {
    category: pipe(STATUS_CATEGORIES.lookup(status.statusCategory.key), Option.getOrElse(Function.constant<StatusCategory>('to_do'))),
    name: status.name,
  };
};

/**
 * Rich text of Jira, such as a description or a comment's body, as Markdown: rich text converted, a string as it is,
 * none as the empty text.
 */
export const richTextMarkdown = (richText: AdfNode | null | string | undefined) => {
  if (Predicate.isString(richText)) {
    return richText;
  }

  if (Predicate.isNullish(richText)) {
    return '';
  }

  return adfToMarkdown(richText);
};

/**
 * The name the configuration gives a Jira link type, or the type's own name.
 */
const linkTypeName = (config: JiraConfig, jiraName: string) => {
  return pipe(
    Record.findFirst(config.linkTypes, (name) => {
      return name === jiraName;
    }),
    Option.match({
      onNone: Function.constant(jiraName),
      onSome: ([name]) => {
        return name;
      },
    }),
  );
};

/**
 * A link of an issue as the kit reads it: an outward link goes from this issue to the other one, an inward link from
 * the other one to this issue.
 */
const issueLink = (config: JiraConfig, key: string, link: JiraIssueLink): Option.Option<IssueLink> => {
  const type = linkTypeName(config, link.type.name);

  if (Predicate.isNotUndefined(link.outwardIssue)) {
    return Option.some({
      from: key,
      id: link.id,
      to: link.outwardIssue.key,
      type,
    });
  }

  return Option.map(Option.fromUndefinedOr(link.inwardIssue), (inward) => {
    return {
      from: inward.key,
      id: link.id,
      to: key,
      type,
    };
  });
};

/**
 * Reads a field's value as JSON; a value of another form reads as `null`.
 */
const decodeJsonValue = Schema.decodeUnknownOption(Schema.Json);

/**
 * Reads the keys of a sub-tasks field.
 */
const decodeSubtasks = Schema.decodeUnknownOption(
  Schema.Array(
    Schema.Struct({
      key: Schema.String,
    }),
  ),
);

/**
 * The value of a field of a Jira issue as Jira sends it, read where it is needed.
 */
type JiraFieldValue = JiraIssue['fields'][string];

/**
 * Reads the sprints of a sprint field.
 */
const decodeSprints = Schema.decodeUnknownOption(SprintSchema.pipe(Schema.Array));

/**
 * The sprints of a sprint field as the kit gives them, `[{id, name, state}]`; none for an empty field.
 */
const sprintsValue = (value: JiraFieldValue): Schema.Json => {
  return pipe(
    decodeSprints(value),
    Option.map(
      Array.map((sprint) => {
        return {
          id: sprint.id,
          name: sprint.name,
          state: sprint.state,
        };
      }),
    ),
    Option.getOrElse(Array.empty),
  );
};

/**
 * The keys of a sub-tasks field; none for an empty field.
 */
const subtasksValue = (value: JiraFieldValue): Schema.Json => {
  return pipe(
    decodeSubtasks(value),
    Option.map(
      Array.map((subtask) => {
        return subtask.key;
      }),
    ),
    Option.getOrElse(Array.empty),
  );
};

/**
 * A named field's value in the kit's shape: `sprint` as the sprints the issue is in, `subtasks` as their keys, any
 * other field as Jira sends it; `null` (`[]` for the lists) when the issue has none.
 */
const namedValue = (name: string, value: JiraFieldValue): Schema.Json => {
  return Match.value(name).pipe(
    Match.when('sprint', () => {
      return sprintsValue(value);
    }),
    Match.when('subtasks', () => {
      return subtasksValue(value);
    }),
    Match.orElse(() => {
      return Option.getOrNull(decodeJsonValue(value));
    }),
  );
};

/**
 * The values of the fields a caller named, by the names it used: a kit name (`estimate`, `sprint`) is read from the
 * field id the configuration gives the issue's project, any other name from the field of that id.
 */
const namedFields = (config: JiraConfig, issue: JiraIssue, names: readonly string[]): IssueFields => {
  const ids = projectFieldIds(config, issueKeyProject(issue.key));

  const entries = Array.map(names, (name) => {
    const id = Option.getOrElse(Record.get(ids, name), Function.constant(name));

    return Tuple.make(name, namedValue(name, issue.fields[id]));
  });

  return Record.fromEntries(entries);
};

/**
 * A Jira issue as `get_issue` gives it: the description converted to Markdown, so the core never reads rich text, the
 * links with their direction, the type with its level in the hierarchy, and the values of the fields the caller named.
 */
export const issueDetails = (config: JiraConfig, issue: JiraIssue, names: readonly string[] = []): IssueDetails => {
  const { fields } = issue;

  return {
    assignee: Option.map(Option.fromNullishOr(fields.assignee), (assignee) => {
      return {
        accountId: assignee.accountId,
        name: assignee.displayName,
      };
    }),
    descriptionMd: richTextMarkdown(fields.description),
    fields: namedFields(config, issue, names),
    key: issue.key,
    links: Array.getSomes(
      Array.map(fields.issuelinks ?? [], (link) => {
        return issueLink(config, issue.key, link);
      }),
    ),
    parent: Option.map(Option.fromNullishOr(fields.parent), (parent) => {
      return parent.key;
    }),
    status: issueStatus(fields.status),
    title: fields.summary,
    type: Option.map(Option.fromNullishOr(fields.issuetype), (type) => {
      return {
        level: type.hierarchyLevel ?? 0,
        name: type.name,
      };
    }),
  };
};
