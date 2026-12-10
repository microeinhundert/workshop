import { Array, Effect, Function, Option, pipe, Record, Result, Schema } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { issuePath, issueUrl, type JiraConnection, readJira, requireKey } from '#src/features/jira/api/jira-client.ts';
import { jqlString, nextPageToken, searchAll, searchPage } from '#src/features/jira/lib/jira-search.ts';
import { projectFieldIds } from '#src/features/jira/model/jira-fields.ts';
import { ISSUE_FIELDS, issueDetails } from '#src/features/jira/model/jira-issue-details.ts';
import { type JiraFoundIssue, JiraIssueSchema, SummaryFieldsSchema } from '#src/features/jira/model/jira-records.ts';
import { issueKeyProject } from '#src/features/tracker/model/issue-key.ts';
import type { FIND_RECENT_OPERATION } from '#src/features/tracker/model/tracker-board-operations.ts';
import type { COUNT_OPERATION, GET_ISSUE_OPERATION, SEARCH_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import type { TrackerCall } from '#src/features/tracker/model/tracker.ts';

/**
 * Reads an issue.
 */
const decodeIssue = HttpClientResponse.schemaBodyJson(JiraIssueSchema);

/**
 * Reads the summary of a found issue.
 */
const decodeSummaryFields = Schema.decodeUnknownOption(SummaryFieldsSchema);

/**
 * `get_issue`: `GET /rest/api/3/issue/{key}` with the fields the kit reads and the ones the caller adds.
 */
export const getIssue = (jira: JiraConnection): TrackerCall<typeof GET_ISSUE_OPERATION> => {
  return Effect.fn('jiraGetIssue')(function* (input) {
    const key = yield* requireKey(jira, 'get_issue', input.key);
    const ids = projectFieldIds(jira.config, issueKeyProject(key));

    const named = Array.map(input.fields, (name) => {
      return Option.getOrElse(Record.get(ids, name), Function.constant(name));
    });

    const fields = pipe(ISSUE_FIELDS, Array.appendAll(named), Array.dedupe, Array.join(','));
    const request = HttpClientRequest.get(issuePath(key)).pipe(HttpClientRequest.setUrlParam('fields', fields));

    const issue = yield* readJira(
      jira,
      {
        operation: 'get_issue',
        request,
      },
      decodeIssue,
    );

    return issueDetails(jira.config, issue, input.fields);
  });
};

/**
 * The key of a found issue, as `search` answers it.
 */
const keyOf = (issue: JiraFoundIssue) => {
  return {
    key: issue.key,
  };
};

/**
 * `search`: one page of a JQL query, the query passed to Jira as it is.
 */
export const search = (jira: JiraConnection): TrackerCall<typeof SEARCH_OPERATION> => {
  return Effect.fn('jiraSearch')(function* (input) {
    const query = {
      fields: input.fields,
      jql: input.query,
      operation: 'search',
    };

    const page = yield* searchPage(jira, query, {
      limit: input.limit,
      token: input.cursor,
    });

    return {
      issues: Array.map(page.issues, keyOf),
      nextCursor: Option.flatten(nextPageToken(page)),
    };
  });
};

/**
 * `count`: the issues a JQL query matches, read as keys alone page by page, a key Jira sends on two pages counted once.
 */
export const count = (jira: JiraConnection): TrackerCall<typeof COUNT_OPERATION> => {
  return Effect.fn('jiraCount')(function* (input) {
    const issues = yield* searchAll(jira, {
      fields: ['key'],
      jql: input.query,
      operation: 'count',
    });

    const keys = Array.dedupe(
      Array.map(issues, (issue) => {
        return issue.key;
      }),
    );

    return {
      count: keys.length,
    };
  });
};

/**
 * `find_recent`: the issues of a project created within the last minutes whose summary is exactly the title, oldest
 * first. Jira's `~` matches words, so the summaries are compared again here, and one that only contains the title is
 * left out.
 */
export const findRecent = (jira: JiraConnection): TrackerCall<typeof FIND_RECENT_OPERATION> => {
  return Effect.fn('jiraFindRecent')(function* (input) {
    const issues = yield* searchAll(jira, {
      fields: ['summary'],
      jql: `project = ${jqlString(input.project)} AND summary ~ ${jqlString(input.title)} AND created >= -${input.sinceMinutes}m ORDER BY created ASC`,
      operation: 'find_recent',
    });

    const found = Array.filterMap(issues, (issue) => {
      return pipe(
        decodeSummaryFields(issue.fields ?? {}),
        Option.filter((fields) => {
          return fields.summary === input.title;
        }),
        Option.map((fields) => {
          return {
            key: issue.key,
            title: fields.summary,
            url: issueUrl(jira.config, issue.key),
          };
        }),
        Result.fromOption(Function.constVoid),
      );
    });

    return {
      issues: found,
    };
  });
};
