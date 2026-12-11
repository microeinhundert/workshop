import { Array, Option, Predicate, Schema } from 'effect';

import { IssueSchema } from '#src/shared/model/github-issue-records.ts';

/**
 * What a test says of an issue: its number, labels, author and assignees, whether a GitHub App filed it, and whether it
 * is a pull request.
 */
interface IssueFacts {
  readonly app?: null | string;
  readonly assignees?: readonly string[];
  readonly isPullRequest?: boolean;
  readonly labels?: readonly string[];
  readonly login?: null | string;
  readonly number: number;
}

/**
 * The GitHub App of an issue's facts as the issue lists it: absent, `null` or the App's slug.
 */
const appOf = (facts: IssueFacts) => {
  if (Predicate.isUndefined(facts.app)) {
    return {};
  }

  return {
    performed_via_github_app: Predicate.isNull(facts.app)
      ? null
      : {
          slug: facts.app,
        },
  };
};

/**
 * The author of an issue's facts as the issue lists it: the owner where the facts name none, `null` for an account that
 * is gone.
 */
const userOf = (facts: IssueFacts) => {
  if (Predicate.isNull(facts.login)) {
    return null;
  }

  return {
    login: facts.login ?? 'owner',
  };
};

/**
 * The pull request key of an issue's facts as the issues list has it: only a pull request carries it.
 */
const pullOf = (facts: IssueFacts) => {
  if (facts.isPullRequest !== true) {
    return {};
  }

  return {
    pull_request: {
      url: 'https://example.test/pull',
    },
  };
};

/**
 * An issue as GitHub lists it, for the facts.
 */
export const issueJson = (facts: IssueFacts) => {
  return {
    ...appOf(facts),
    ...pullOf(facts),
    assignees: Array.map(facts.assignees ?? [], (login) => {
      return {
        login,
      };
    }),
    created_at: '2026-01-01T00:00:00Z',
    labels: Array.map(facts.labels ?? [], (name) => {
      return {
        name,
      };
    }),
    number: facts.number,
    state: 'open',
    title: `Issue ${facts.number}`,
    user: userOf(facts),
  };
};

/**
 * Decodes an issue.
 */
const decodeIssue = Schema.decodeOption(IssueSchema);

/**
 * The same issue, decoded.
 */
export const issueOf = (facts: IssueFacts) => {
  return Option.getOrThrow(decodeIssue(issueJson(facts)));
};
