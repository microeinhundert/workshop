import { Array, Function, Option, pipe, String } from 'effect';

import type { IssueComment, IssueDetails, IssueLink } from '#src/features/tracker/model/tracker-records.ts';

/**
 * A row of the field table: the field's name and its value, or none when the row is left out.
 */
type ReportRow = readonly [string, Option.Option<string>];

/**
 * A table cell's text, with a pipe written as its character reference so it does not end the cell, and a line break
 * kept on one line.
 */
const cell = (text: string) => {
  return pipe(text, String.replaceAll('|', '&#124;'), String.replaceAll('\n', ' '));
};

/**
 * A link as one relation, with its direction: `T-2 blocks T-3`.
 */
const relation = (link: IssueLink) => {
  return `${link.from} ${link.type} ${link.to}`;
};

/**
 * The rows of the field table of an issue at the given URL, if the tracker gave one; a row without a value is left out.
 */
const reportRows = (issue: IssueDetails, url: Option.Option<string>): readonly ReportRow[] => {
  const links = Array.map(issue.links, (link): ReportRow => {
    return ['Link', Option.some(relation(link))];
  });

  return [
    ['URL', url],
    [
      'Type',
      Option.map(issue.type, (type) => {
        return type.name;
      }),
    ],
    ['Status', Option.some(`${issue.status.name} (${issue.status.category})`)],
    [
      'Assignee',
      issue.assignee.pipe(
        Option.map((person) => {
          return person.name;
        }),
        Option.orElseSome(Function.constant('unassigned')),
      ),
    ],
    ['Parent', issue.parent],
    ...links,
  ];
};

/**
 * The field table of an issue: a row per field that has a value.
 */
const fieldTable = (issue: IssueDetails, url: Option.Option<string>) => {
  const rows = Array.getSomes(
    Array.map(reportRows(issue, url), ([field, value]) => {
      return Option.map(value, (text) => {
        return `| ${field} | ${cell(text)} |`;
      });
    }),
  );

  return ['| Field | Value |', '| --- | --- |', ...rows];
};

/**
 * The description section of an issue, left out when it has none.
 */
const descriptionSection = (issue: IssueDetails): readonly string[] => {
  if (String.isEmpty(String.trim(issue.descriptionMd))) {
    return [];
  }

  return ['', '## Description', '', issue.descriptionMd];
};

/**
 * The date a comment was written, as its time reads it (`YYYY-MM-DD`, the author's own day), or the whole time when it
 * does not start with a date.
 */
const commentDate = (comment: IssueComment) => {
  return pipe(
    comment.createdAt,
    String.match(/^\d{4}-\d{2}-\d{2}/u),
    Option.flatMap(Array.head),
    Option.getOrElse(() => {
      return comment.createdAt;
    }),
  );
};

/**
 * A comment as a subsection: its author (`unknown author` when the tracker names none) and date, then its text.
 */
const commentLines = (comment: IssueComment) => {
  const author = Option.match(comment.author, {
    onNone: Function.constant('unknown author'),
    onSome: (person) => {
      return person.name;
    },
  });

  return ['', `### ${author} · ${commentDate(comment)}`, '', comment.bodyMd];
};

/**
 * The comments section of an issue, oldest first, or `No comments.`; left out when the comments were not asked for.
 */
const commentsSection = (comments: Option.Option<readonly IssueComment[]>): readonly string[] => {
  return Option.match(comments, {
    onNone: Function.constant([]),
    onSome: (thread) => {
      if (Array.isReadonlyArrayEmpty(thread)) {
        return ['', '## Comments', '', 'No comments.'];
      }

      return ['', '## Comments', ...Array.flatMap(thread, commentLines)];
    },
  });
};

/**
 * The Markdown report `tracker show` prints for an issue at the given URL: a heading with its key and title, a table of
 * its fields (its URL first, then its type, status, assignee or `unassigned`, parent and links with their direction,
 * each row left out when empty), its description and, when they were asked for, its comments.
 */
export const issueReport = (issue: IssueDetails, url: Option.Option<string>, comments: Option.Option<readonly IssueComment[]>) => {
  return Array.join([`# ${issue.key} ${issue.title}`, '', ...fieldTable(issue, url), ...descriptionSection(issue), ...commentsSection(comments)], '\n');
};
