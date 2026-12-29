import { Array, Console, DateTime, Effect, Option, Order } from 'effect';

import { blockersOf, livePullRequests, openIssues } from '#src/features/tracker/api/github-tracker.ts';
import { staleLines, staleReasons } from '#src/features/tracker/model/stale-reasons.ts';
import type { OpenIssue } from '#src/features/tracker/model/tracker-records.ts';
import { repositoryOf } from '#src/shared/api/origin-repository.ts';

/**
 * How many issues' blockers are asked for at once.
 */
const REQUESTS = 8;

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
