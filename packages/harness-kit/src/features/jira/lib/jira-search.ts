import { Array, Effect, HashSet, Option, pipe, Schema, String } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { type JiraConnection, jiraRefusal, jiraViolation, readJira } from '#src/features/jira/api/jira-client.ts';
import { type JiraFoundIssue, type JiraSearchPage, JiraSearchPageSchema } from '#src/features/jira/model/jira-records.ts';
import type { ExternalFailure } from '#src/shared/model/protocol-failures.ts';

/**
 * How many issues a page asks for when the adapter reads every page of a query.
 */
export const JIRA_PAGE_SIZE = 100;

/**
 * One search: the operation it serves, its JQL and the fields it asks for.
 */
export interface JiraQuery {
  readonly fields: readonly string[];
  readonly jql: string;
  readonly operation: string;
}

/**
 * Which page of a search to ask for: how many issues, after the page of the given token (the first page without one).
 */
export interface PageRequest {
  readonly limit: number;
  readonly token: Option.Option<string>;
}

/**
 * The body of `POST /rest/api/3/search/jql`.
 */
const SearchBodySchema = Schema.Struct({
  fields: Schema.Array(Schema.String),
  jql: Schema.String,
  maxResults: Schema.Int,
  nextPageToken: Schema.OptionFromOptionalKey(Schema.String),
});

/**
 * Sets the body of a search request.
 */
const withSearchBody = HttpClientRequest.schemaBodyJson(SearchBodySchema);

/**
 * Reads a page of a search.
 */
const decodeSearchPage = HttpClientResponse.schemaBodyJson(JiraSearchPageSchema);

/**
 * Asks Jira for one page of a search (`POST /rest/api/3/search/jql`).
 */
export const searchPage = Effect.fn('searchPage')(function* (jira: JiraConnection, query: JiraQuery, page: PageRequest) {
  const request = yield* Effect.orDie(
    withSearchBody(HttpClientRequest.post('/rest/api/3/search/jql'), {
      fields: query.fields,
      jql: query.jql,
      maxResults: page.limit,
      nextPageToken: page.token,
    }),
  );

  return yield* readJira(
    jira,
    {
      operation: query.operation,
      request,
    },
    decodeSearchPage,
  );
});

/**
 * The token of the page after this one, or none for the last page: Jira marks it with `isLast`, or, without it, by
 * sending no token. A next page without a token is `some(none)`.
 */
export const nextPageToken = (page: JiraSearchPage) => {
  const token = Option.fromNullishOr(page.nextPageToken);

  if (page.isLast ?? Option.isNone(token)) {
    return Option.none<Option.Option<string>>();
  }

  return Option.some(token);
};

/**
 * Where a search that reads every page stands: the next page's token, the tokens Jira already sent, the pages read and
 * the issues found so far.
 */
interface Paging {
  readonly issues: readonly JiraFoundIssue[];
  readonly pages: number;
  readonly seen: HashSet.HashSet<string>;
  readonly token: Option.Option<string>;
}

/**
 * The paging after a page that is not the last, read with the given token: a page without a token, or with one Jira
 * sent before, fails as an answer that would never end; a search at the page cap is refused as too broad.
 */
const nextPaging = (jira: JiraConnection, query: JiraQuery, paging: Paging) => {
  return (token: Option.Option<string>): Effect.Effect<Paging, ExternalFailure> => {
    if (paging.pages >= jira.config.maxPages) {
      return Effect.fail(jiraRefusal(query.operation, 'invalid', `the query still had more pages after ${jira.config.maxPages}; narrow it: ${query.jql}`));
    }

    const fresh = Option.filter(token, (next) => {
      return !HashSet.has(paging.seen, next);
    });

    return Effect.mapBoth(Effect.fromOption(fresh), {
      onFailure: () => {
        return jiraViolation(query.operation, 'Jira sent no new page cursor');
      },
      onSuccess: (next): Paging => {
        return {
          ...paging,
          seen: HashSet.add(paging.seen, next),
          token: Option.some(next),
        };
      },
    });
  };
};

/**
 * Reads the pages of a search from where the paging stands, to the last.
 */
const readPages = (jira: JiraConnection, query: JiraQuery, paging: Paging): Effect.Effect<readonly JiraFoundIssue[], ExternalFailure> => {
  return Effect.flatMap(
    searchPage(jira, query, {
      limit: JIRA_PAGE_SIZE,
      token: paging.token,
    }),
    (page) => {
      const read: Paging = {
        ...paging,
        issues: Array.appendAll(paging.issues, page.issues),
        pages: paging.pages + 1,
      };

      return Option.match(nextPageToken(page), {
        onNone: () => {
          return Effect.succeed(read.issues);
        },
        onSome: (token) => {
          return Effect.flatMap(nextPaging(jira, query, read)(token), (next) => {
            return readPages(jira, query, next);
          });
        },
      });
    },
  );
};

/**
 * Every issue a search finds, page by page up to the configured page cap; a page cursor Jira sends twice, or a next
 * page without one, fails the search instead of looping.
 */
export const searchAll = (jira: JiraConnection, query: JiraQuery) => {
  return readPages(jira, query, {
    issues: [],
    pages: 0,
    seen: HashSet.empty(),
    token: Option.none(),
  });
};

/**
 * A backslash.
 */
const BACKSLASH = '\\';

/**
 * A value as a JQL string: in double quotes, with every backslash and double quote escaped.
 */
export const jqlString = (value: string) => {
  return `"${pipe(value, String.replaceAll(BACKSLASH, pipe(BACKSLASH, String.repeat(2))), String.replaceAll('"', `${BACKSLASH}"`))}"`;
};
