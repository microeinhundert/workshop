import { unindent } from '@microeinhundert/effect-kit';
import { encodeJson } from '@microeinhundert/test-kit';
import { Array, Effect, Option, type Schema } from 'effect';

import { RECORDED, RECORDED_ANSWERS } from '#tests/helpers/recorded-pull-request.ts';
import { headCommit, type PullRequestAnswers } from '#tests/helpers/repository-pull-request-answers.ts';
import { PULL_REQUEST_ANSWERS } from '#tests/helpers/repository-pull-requests.ts';

/**
 * How the stand-in prints an answer it holds: as it stands (`cat`), for one that is already cut down as the Policy's
 * `jq` filter does, or through the filter the Policy asks with, which is the fourth argument (`gh api <endpoint> --jq
 * <filter>`), for one as GitHub gives it. `jq -c` prints one line for each page, as `gh api --jq` does for an object or
 * a list.
 */
type Printer = 'cat' | 'jq -c "$4"';

/**
 * The branch of the stand-in's `case` that prints an answer for the endpoints a pattern matches, each page of it one
 * line of JSON; none for an answer `gh` fails for, which the last branch then takes.
 */
const branch = (printer: Printer, pattern: string, answer: Option.Option<readonly Schema.Json[]>) => {
  return Effect.transposeOption(
    Option.map(
      answer,
      Effect.fnUntraced(function* (pages) {
        const lines = yield* Effect.forEach(
          pages,
          (page) => {
            return encodeJson(page);
          },
          {
            concurrency: 1,
          },
        );

        return `  ${pattern}) ${printer} <<'ANSWER'\n${Array.join(lines, '\n')}\nANSWER\n  ;;`;
      }),
    ),
  );
};

/**
 * The branches of the stand-in's `case` for one pull request with the given head commit: the pull request itself, its
 * reviews and files, and the check runs and comparison of the commit, each endpoint with whatever query follows it.
 */
const branchesOf = (printer: Printer, commit: string, { checkRuns, comparison, files, number, pullRequest, reviews }: PullRequestAnswers) => {
  return Effect.map(
    Effect.all(
      [
        branch(printer, `*/pulls/${number}`, Option.some([pullRequest])),
        branch(printer, `*/pulls/${number}/reviews\\?*`, Option.map(reviews, Array.of)),
        branch(printer, `*/pulls/${number}/files\\?*`, files),
        branch(printer, `*/commits/${commit}/check-runs\\?*`, Option.map(checkRuns, Array.of)),
        branch(printer, `*/compare/main...${commit}\\?*`, Option.map(comparison, Array.of)),
      ],
      {
        concurrency: 1,
      },
    ),
    Array.getSomes,
  );
};

/**
 * What the stand-in does for an endpoint no branch answers, as `gh` does for one GitHub does not know: it prints
 * GitHub's error in place of the answer, says so on standard error and fails.
 */
const NOT_FOUND = `  *) echo '{"message":"Not Found","status":"404"}'; echo 'gh: Not Found (HTTP 404)' >&2; exit 1 ;;`;

/**
 * A stand-in for `gh`, so that no test asks GitHub: a script that answers the questions the `merge-target` Policy asks
 * about the pull requests of the tests (`PULL_REQUEST_ANSWERS`), by the endpoint, which is its second argument, and
 * fails for any other. The recorded pull request (`RECORDED_ANSWERS`) it answers as GitHub does, through the Policy's
 * own filter and the machine's `jq`.
 */
export const ghStandIn = Effect.gen(function* () {
  const recorded = yield* branchesOf('jq -c "$4"', RECORDED.commit, RECORDED_ANSWERS);

  const prepared = yield* Effect.forEach(
    PULL_REQUEST_ANSWERS,
    (answers) => {
      return branchesOf('cat', headCommit(answers.number), answers);
    },
    {
      concurrency: 1,
    },
  );

  return Array.join(['#!/bin/sh', 'case "$2" in', ...recorded, ...Array.flatten(prepared), NOT_FOUND, 'esac', ''], '\n');
});

/**
 * A stand-in for a `gh` that does not answer: it waits longer than a hook may run, as `gh` does on a network that
 * takes its requests and sends nothing back.
 */
export const HANGING_GH = unindent`
  #!/bin/sh
  exec sleep 60
`;
