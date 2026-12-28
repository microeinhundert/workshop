import { Array, DateTime, Duration, Filter, Option, Predicate, String } from 'effect';

import type { Blocker, OpenIssue, PullRequest } from '#src/features/tracker/model/tracker-records.ts';
import { boxesIn, intentionsIn, namedIn } from '#src/features/tracker/model/tracker-text.ts';

/**
 * How long an issue whose boxes are all ticked may wait for its pull request. Boxes are ticked as the work is proved,
 * so a finished ticket of a branch that is still built on looks the same as a forgotten one until then.
 */
const QUIET = Duration.days(1);

/**
 * What an issue is judged by beside itself: the issues it was made to wait for, none where they are all open, the pull
 * requests that are open or were merged, and the time.
 */
interface Surroundings {
  readonly blockers: readonly Blocker[];
  readonly now: DateTime.Utc;
  readonly pullRequests: readonly PullRequest[];
}

/**
 * Pull requests in words: `pull request #1 has`, `pull requests #1, #2 have`.
 */
const haveIn = (pullRequests: readonly PullRequest[]) => {
  const numbers = Array.map(pullRequests, ({ number }) => {
    return `#${number}`;
  });

  if (Predicate.isTupleOf(numbers, 1)) {
    return `pull request ${numbers[0]} has`;
  }

  return `pull requests ${Array.join(numbers, ', ')} have`;
};

/**
 * A reason in words made of what it rests on, none where it rests on nothing.
 */
const reasonOf = <Ground>(grounds: readonly Ground[], say: (grounds: readonly Ground[]) => string) => {
  return Option.liftPredicate(say(grounds), () => {
    return Array.isReadonlyArrayNonEmpty(grounds);
  });
};

/**
 * Whether a pull request was merged after the last change of the issue.
 */
const isMergedSince = ({ changedAt }: OpenIssue, { mergedAt }: PullRequest) => {
  return Predicate.isNotNull(mergedAt) && DateTime.isLessThan(changedAt, mergedAt);
};

/**
 * That a merged pull request was to close the issue, which GitHub did not do: it reads the first of several numbers
 * after a keyword, and not every keyword of a long text. An issue that
 * was closed and opened again is open on purpose, until another one is merged after its last change.
 */
const closingReason = (issue: OpenIssue, merged: readonly PullRequest[]) => {
  const closing = Array.filter(merged, (pullRequest) => {
    if (issue.isReopened && !isMergedSince(issue, pullRequest)) {
      return false;
    }

    return Array.contains(intentionsIn(pullRequest.body).closes, issue.number);
  });

  return reasonOf(closing, (pullRequests) => {
    return `${haveIn(pullRequests)} merged to close this, and it is still open`;
  });
};

/**
 * That a part of the issue was merged and nobody has touched the issue since, so its text may not say so.
 */
const partReason = (issue: OpenIssue, merged: readonly PullRequest[]) => {
  const parts = Array.filter(merged, (pullRequest) => {
    return isMergedSince(issue, pullRequest) && Array.contains(intentionsIn(pullRequest.body).partOf, issue.number);
  });

  return reasonOf(parts, (pullRequests) => {
    return `${haveIn(pullRequests)} merged as a part of this, and nothing was changed here since`;
  });
};

/**
 * Whether the work of an issue may still be under way: an open pull request names it, or it changed a short while ago.
 */
const isUnderWay = (issue: OpenIssue, open: readonly PullRequest[], now: DateTime.Utc) => {
  const isNamed = Array.some(open, ({ body }) => {
    return Array.contains(namedIn(body), issue.number);
  });

  return isNamed || Duration.isLessThan(DateTime.distance(issue.changedAt, now), QUIET);
};

/**
 * That every box is ticked, where the issue has any.
 */
const boxReason = ({ body }: OpenIssue) => {
  const { all, unticked } = boxesIn(body);

  return Option.liftPredicate(`every box is ticked (${all})`, () => {
    return all > 0 && unticked === 0;
  });
};

/**
 * That the issue waits for one that was closed as not planned, whether or not it waits for others too.
 */
const droppedReason = (blockers: readonly Blocker[]) => {
  const dropped = Array.filter(blockers, ({ isDropped }) => {
    return isDropped;
  });

  return reasonOf(dropped, (issues) => {
    const numbers = Array.map(issues, ({ number }) => {
      return `#${number}`;
    });

    return `it waits for work that will not come: closed as not planned, ${Array.join(numbers, ', ')}`;
  });
};

/**
 * That all the issue waits for is closed, but one of them with boxes nobody ticked. One that was simply finished is no
 * reason: the issue is then ready to be worked on.
 */
const unfinishedReason = (blockers: readonly Blocker[]) => {
  const unfinished = Array.flatMap(blockers, ({ body, isDropped, number }) => {
    const { unticked } = boxesIn(body);

    if (isDropped || unticked === 0) {
      return [];
    }

    return [`#${number} (${unticked})`];
  });

  const isHeld = Array.some(blockers, ({ isOpen }) => {
    return isOpen;
  });

  return reasonOf(isHeld ? [] : unfinished, (issues) => {
    return `all it waits for is closed, but with boxes left unticked: ${Array.join(issues, ', ')}`;
  });
};

/**
 * Every reason to take an open issue for finished or left behind, none for one that is neither. Ticked boxes count
 * where a merged pull request points to the issue already, or where nothing shows that the work is still under way.
 */
export const staleReasons = (issue: OpenIssue, { blockers, now, pullRequests }: Surroundings): readonly string[] => {
  const [merged, open] = Array.partition(
    pullRequests,
    Filter.fromPredicate(({ mergedAt }) => {
      return Predicate.isNotNull(mergedAt);
    }),
  );

  const landed = Array.getSomes([closingReason(issue, merged), partReason(issue, merged)]);

  const boxes = Option.filter(boxReason(issue), () => {
    return Array.isReadonlyArrayNonEmpty(landed) || !isUnderWay(issue, open, now);
  });

  return [...landed, ...Array.getSomes([boxes, droppedReason(blockers), unfinishedReason(blockers)])];
};

/**
 * What a line of a terminal cannot hold as it is: control characters, invisible ones that turn a text around, and the
 * separators of lines.
 */
const UNPRINTABLE = /(?:(?!\u200D)[\p{Cc}\p{Cf}\u2028\u2029])+/gu;

/**
 * An issue with its reasons as lines to print. Its title is a stranger's text, so nothing in it reaches the terminal
 * but what can be read.
 */
export const staleLines = ({ number, title }: OpenIssue, reasons: readonly string[]) => {
  const readable = String.trim(String.replaceAll(title, UNPRINTABLE, ' '));

  return [
    `#${number} ${readable}`,
    ...Array.map(reasons, (reason) => {
      return `  - ${reason}`;
    }),
  ];
};
