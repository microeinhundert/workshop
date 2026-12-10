import { Array, Function, Match, Option, pipe, String } from 'effect';

import type { CommandKind } from '#src/features/forge/model/forge-records.ts';
import { endpointPath, type GhApiCall, readGhApiCall } from '#src/features/github/model/gh-api-call.ts';
import { reviewApproves } from '#src/features/github/model/gh-review-approval.ts';

/**
 * The verbs of `gh pr` that only read.
 */
const PR_READ_VERBS = ['checks', 'diff', 'list', 'status', 'view'];

/**
 * The verbs of any other `gh` command group that only read, such as `gh issue list` or `gh run watch`.
 */
const READ_VERBS = [...PR_READ_VERBS, 'watch'];

/**
 * The `gh` commands that only read, whatever follows them.
 */
const READ_COMMANDS = ['--help', '--version', '-h', 'browse', 'help', 'search', 'status', 'version'];

/**
 * The options of a command group that take the repository as their value.
 */
const REPOSITORY_OPTIONS = ['-R', '--repo'];

/**
 * The REST methods that only read.
 */
const READ_METHODS = ['GET', 'HEAD'];

/**
 * A number or id in a REST path: digits, or a word a shell expansion gives (`$PR`, `${PR}`, `$(…)`, a backtick
 * substitution), whose value cannot be read.
 */
const NUMBER = '(?:\\d+|[^/]*[$`][^/]*)';

/**
 * The REST path that merges a pull request (`PUT`).
 */
const MERGE_PATH = new RegExp(`(?:/pulls/${NUMBER}/merge|/merges)$`, 'u');

/**
 * The REST path that posts a review (`POST`), or submits a pending one (`…/reviews/<id>/events`), which approves with
 * the field `event=APPROVE`.
 */
const REVIEW_PATH = new RegExp(`/pulls/${NUMBER}/reviews(?:/${NUMBER}/events)?$`, 'u');

/**
 * A GraphQL mutation.
 */
const MUTATION = /\bmutation\b/u;

/**
 * A GraphQL mutation that merges a pull request or arms its auto-merge.
 */
const MERGE_MUTATION = /\b(?:mergePullRequest|enablePullRequestAutoMerge|mergeBranch)\b/u;

/**
 * A GraphQL mutation that adds an approving review.
 */
const APPROVE_MUTATION = /\b(?:addPullRequestReview|submitPullRequestReview)\b[\s\S]*(?:\bAPPROVE\b|\$)/u;

/**
 * A query whose text, or whose mutation, a shell expansion gives (`$QUERY`, `mutation $Q`), which cannot be read.
 */
const EXPANDED_QUERY = /^\$|\bmutation\s*\$/u;

/**
 * Quotes left around a value, as in `--method='PUT'`.
 */
const QUOTES = /["']/gu;

/**
 * Whether a word is one of the given words.
 */
const among = (words: readonly string[]) => {
  return (word: string) => {
    return Array.contains(words, word);
  };
};

/**
 * The verb of a command group's words: the first word that is not an option, skipping the value of `-R`/`--repo`.
 */
const verbOf = (words: readonly string[]): Option.Option<string> => {
  if (!Array.isReadonlyArrayNonEmpty(words)) {
    return Option.none();
  }

  const word = Array.headNonEmpty(words);
  const rest = Array.tailNonEmpty(words);

  if (Array.contains(REPOSITORY_OPTIONS, word)) {
    return verbOf(Array.drop(rest, 1));
  }

  if (pipe(word, String.startsWith('-'))) {
    return verbOf(rest);
  }

  return Option.some(word);
};

/**
 * What a `gh pr review` does: approves, or writes a review of another kind.
 */
const reviewKind = (words: readonly string[]): CommandKind => {
  if (reviewApproves(words)) {
    return 'approve';
  }

  return 'write';
};

/**
 * What a `gh pr` command does, from the words after `pr`: nothing at all reads (it prints help), options without a verb
 * write, as an unknown verb does.
 */
const pullRequestKind = (words: readonly string[]): CommandKind => {
  if (!Array.isReadonlyArrayNonEmpty(words)) {
    return 'read';
  }

  return Match.value(Option.getOrElse(verbOf(words), Function.constant(''))).pipe(
    Match.when('merge', Function.constant<CommandKind>('merge')),
    Match.when('review', () => {
      return reviewKind(words);
    }),
    Match.when(among(PR_READ_VERBS), Function.constant<CommandKind>('read')),
    Match.orElse(Function.constant<CommandKind>('write')),
  );
};

/**
 * What any other `gh` command group does, from the words after its name.
 */
const groupKind = (words: readonly string[]): CommandKind => {
  if (!Array.isReadonlyArrayNonEmpty(words)) {
    return 'read';
  }

  if (Option.exists(verbOf(words), among(READ_VERBS))) {
    return 'read';
  }

  return 'write';
};

/**
 * The value of the field of the given name a call sends, if any.
 */
const fieldValue = (call: GhApiCall, name: string) => {
  const prefix = `${name}=`;

  return Array.findFirst(call.fields, String.startsWith(prefix)).pipe(
    Option.map((field) => {
      return pipe(field, String.slice(prefix.length));
    }),
  );
};

/**
 * What a GraphQL mutation does: merges, approves or writes.
 */
const mutationKind = (text: string): CommandKind => {
  if (MERGE_MUTATION.test(text)) {
    return 'merge';
  }

  if (APPROVE_MUTATION.test(text)) {
    return 'approve';
  }

  return 'write';
};

/**
 * What a `gh api graphql` call does: a query read from a file or the input, or given by a shell expansion, cannot be
 * read; a mutation merges, approves or writes; anything else reads.
 */
const graphqlKind = (call: GhApiCall): CommandKind => {
  const query = fieldValue(call, 'query');
  const text = Option.getOrElse(query, Function.constant(''));

  if (call.input || Option.exists(query, String.startsWith('@')) || EXPANDED_QUERY.test(text)) {
    return 'unreadable';
  }

  if (!MUTATION.test(text)) {
    return 'read';
  }

  return mutationKind(text);
};

/**
 * The method of a REST call: the one it was given, unquoted and in capitals, or the one `gh` picks, `POST` when it
 * sends fields or a body and `GET` otherwise.
 */
const restMethod = (call: GhApiCall) => {
  return Option.match(call.method, {
    onNone: () => {
      if (call.input || Array.isReadonlyArrayNonEmpty(call.fields)) {
        return 'POST';
      }

      return 'GET';
    },
    onSome: (method) => {
      return pipe(method, String.replaceAll(QUOTES, ''), String.toUpperCase);
    },
  });
};

/**
 * Whether a field's value comes from a file (`@…`) or a shell expansion, so its text cannot be read.
 */
const readElsewhere = (value: string) => {
  return pipe(value, String.startsWith('@')) || pipe(value, String.includes('$'));
};

/**
 * Whether a review's event approves, or may: `APPROVE`, or a value read from a file (`@…`) or a shell expansion.
 */
const approvingEvent = (event: string) => {
  return event === 'APPROVE' || readElsewhere(event);
};

/**
 * Whether a REST call posts an approving review, or one whose event comes from its input.
 */
const postsApproval = (call: GhApiCall, path: string) => {
  if (!REVIEW_PATH.test(path)) {
    return false;
  }

  return call.input || Option.exists(fieldValue(call, 'event'), approvingEvent);
};

/**
 * What a REST call of `gh api` does: a read method reads, a write to a pull request's merge path or to the merges of
 * branches merges, a `POST` of an approving review approves, and anything else writes.
 */
const restKind = (call: GhApiCall, path: string): CommandKind => {
  const method = restMethod(call);

  if (Array.contains(READ_METHODS, method)) {
    return 'read';
  }

  if (method !== 'DELETE' && MERGE_PATH.test(path)) {
    return 'merge';
  }

  if (method === 'POST' && postsApproval(call, path)) {
    return 'approve';
  }

  return 'write';
};

/**
 * What a `gh api` command does, from the words after `api`.
 */
const apiKind = (words: readonly string[]): CommandKind => {
  const call = readGhApiCall(words);
  const endpoint = endpointPath(call);

  return Match.value(endpoint).pipe(
    Match.when('graphql', () => {
      return graphqlKind(call);
    }),
    Match.orElse(() => {
      return restKind(call, endpoint);
    }),
  );
};

/**
 * What the words after `gh` do to GitHub.
 */
const ghArgumentsKind = (words: readonly string[]): CommandKind => {
  if (!Array.isReadonlyArrayNonEmpty(words)) {
    return 'read';
  }

  const rest = Array.tailNonEmpty(words);

  return Match.value(Array.headNonEmpty(words)).pipe(
    Match.when('api', () => {
      return apiKind(rest);
    }),
    Match.when('pr', () => {
      return pullRequestKind(rest);
    }),
    Match.when(among(READ_COMMANDS), Function.constant<CommandKind>('read')),
    Match.orElse(() => {
      return groupKind(rest);
    }),
  );
};

/**
 * Whether a program word runs GitHub's CLI: `gh`, or a path to it.
 */
const isGh = (program: string) => {
  return program === 'gh' || pipe(program, String.endsWith('/gh'));
};

/**
 * What a command line, as its words, does to GitHub, read the way `gh` reads it: `none` when it does not run `gh`, and
 * otherwise `read`, `write`, `merge` (`gh pr merge`, the merge endpoint, a merge mutation) or `approve` (`gh pr review
 * --approve`, an approving review). Whatever cannot be read for sure, such as `gh pr` options without a verb or a
 * GraphQL query from a file, counts as `write`.
 */
export const ghCommandKind = (argv: readonly string[]): CommandKind => {
  if (!Option.exists(Array.head(argv), isGh)) {
    return 'none';
  }

  return ghArgumentsKind(Array.drop(argv, 1));
};
