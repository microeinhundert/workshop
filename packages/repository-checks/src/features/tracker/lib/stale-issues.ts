import { ToolFailed } from '@microeinhundert/effect-kit';
import { originUrl, parseRepositorySlug, repositorySlugText } from '@microeinhundert/git';
import { Array, Console, DateTime, Duration, Effect, Option, Order, pipe } from 'effect';

import { blockersOf, livePullRequests, openIssues } from '#src/features/tracker/api/github-tracker.ts';
import { staleLines, staleReasons } from '#src/features/tracker/model/stale-reasons.ts';
import type { OpenIssue } from '#src/features/tracker/model/tracker-records.ts';

/**
 * How long git may take to name a remote.
 */
const GIT_DEADLINE = Duration.seconds(10);

/**
 * How many issues' blockers are asked for at once.
 */
const REQUESTS = 8;

/**
 * The repository on GitHub a working copy was cloned from, as `owner/name`.
 * A cloud session's remote is a proxy whose address ends in both too.
 */
const repositoryOf = Effect.fnUntraced(function* (root: string) {
  const url = yield* originUrl(root, GIT_DEADLINE).pipe(
    Effect.mapError(({ message }) => {
      return ToolFailed.make({
        message: 'The remote `origin` could not be read, so neither could its issues.',
        output: message,
      });
    }),
  );

  const slug = pipe(url, Option.flatMap(parseRepositorySlug), Option.map(repositorySlugText));

  if (Option.isNone(slug)) {
    return yield* ToolFailed.make({
      message: 'The remote `origin` names no repository on GitHub, so no issue could be read.',
      output: '',
    });
  }

  return slug.value;
});

/**
 * Whether one of the issues an issue was made to wait for is closed.
 */
const hasClosedBlocker = ({ blockers }: OpenIssue) => {
  return blockers.all > blockers.open;
};

/**
 * The issues in the order of their numbers.
 */
const inOrder = (issues: readonly OpenIssue[]) => {
  return Array.sortWith(
    issues,
    ({ number }) => {
      return number;
    },
    Order.Number,
  );
};

/**
 * What the command prints: each stale issue with its reasons and how many there are, or that there is none.
 */
const reportOf = (stale: readonly (readonly string[])[], all: number) => {
  if (Array.isReadonlyArrayEmpty(stale)) {
    return `None of the ${all} open issues looks finished or left behind.`;
  }

  const summary = `${stale.length} of the ${all} open issues look finished or left behind. Read each before you close or correct it.`;

  return Array.join([...Array.flatten(stale), '', summary], '\n');
};

/**
 * Prints the open issues of the working copy's repository that look finished or
 * left behind, each with every reason, or that there is none. It only reads.
 */
export const printStaleIssues = Effect.fn('printStaleIssues')(function* (root: string) {
  const repository = yield* repositoryOf(root);

  const [issues, pullRequests] = yield* Effect.all([openIssues(repository), livePullRequests(repository)], {
    concurrency: 'unbounded',
  });

  const now = yield* DateTime.now;

  const judged = yield* Effect.forEach(
    inOrder(issues),
    Effect.fnUntraced(function* (issue) {
      const blockers = hasClosedBlocker(issue) ? yield* blockersOf(repository, issue.number) : [];

      const reasons = staleReasons(issue, {
        blockers,
        now,
        pullRequests,
      });

      return Option.liftPredicate(staleLines(issue, reasons), () => {
        return Array.isReadonlyArrayNonEmpty(reasons);
      });
    }),
    {
      concurrency: REQUESTS,
    },
  );

  yield* Console.log(reportOf(Array.getSomes(judged), issues.length));
});
