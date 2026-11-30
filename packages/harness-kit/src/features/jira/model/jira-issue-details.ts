import { LookupTable } from '@studio/effect-kit';
import { Array, Function, Option, pipe, Predicate, Record } from 'effect';

import { type AdfNode, adfToMarkdown } from '#src/features/jira/model/adf-markdown.ts';
import type { JiraConfig } from '#src/features/jira/model/jira-config.ts';
import type { JiraIssue, JiraIssueLink, JiraStatus } from '#src/features/jira/model/jira-records.ts';
import type { IssueDetails, IssueLink, IssueStatus, StatusCategory } from '#src/features/tracker/model/tracker-records.ts';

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
    category: pipe(LookupTable.lookup(STATUS_CATEGORIES, status.statusCategory.key), Option.getOrElse(Function.constant<StatusCategory>('to_do'))),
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
 * A link of an issue as the kit reads it: an outward link goes from this issue to the other one, an inward link from the
 * other one to this issue.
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
 * A Jira issue as `get_issue` gives it: the description converted to Markdown, so the core never reads rich text, the
 * links with their direction, and the type with its level in the hierarchy.
 */
export const issueDetails = (config: JiraConfig, issue: JiraIssue): IssueDetails => {
  const { fields } = issue;

  return {
    assignee: Option.map(Option.fromNullishOr(fields.assignee), (assignee) => {
      return {
        accountId: assignee.accountId,
        name: assignee.displayName,
      };
    }),
    descriptionMd: richTextMarkdown(fields.description),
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
