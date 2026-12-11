import { Array, DateTime, Effect, Function, Option, Order, pipe, Predicate, Result } from 'effect';

import { readClaimCommentsBy } from '#src/features/claim/api/claim-comments.ts';
import { holdingOf, judgedAt } from '#src/features/claim/lib/claim-decisions.ts';
import { classifyIssue, entryOf, entryOrder, type QueueList } from '#src/features/queue/lib/queue-classification.ts';
import type { InProgressEntry, Queue } from '#src/features/queue/model/queue-records.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { readStableListing } from '#src/shared/api/stable-listing.ts';
import { decodeIssues, hasLabel, type Issue } from '#src/shared/model/github-issue-records.ts';
import { decodeRepository } from '#src/shared/model/github-records.ts';
import { AGENT_PAUSE_LABEL } from '#src/shared/model/task-labels.ts';

/**
 * The issues of a repository and its owner, as an open queue reads them.
 */
interface Lists {
  readonly issues: readonly Issue[];
  readonly owner: string;
  readonly repository: string;
}

/**
 * The entry of an issue a run works on: the state its comment holds and who holds it until when.
 */
const inProgressEntryOf = Effect.fn('inProgressEntryOf')(function* (lists: Lists, issue: Issue) {
  const listing = yield* readClaimCommentsBy(lists.owner, lists.repository, issue.number);
  const clock = yield* DateTime.now;
  const now = judgedAt(clock, listing.claims);

  const entry: InProgressEntry = {
    ...entryOf(issue, lists.owner),
    claim: Option.match(holdingOf(listing.claims, now), {
      onNone: Function.constNull,
      onSome: (holding) => {
        return {
          holder: holding.run,
          until: holding.until,
        };
      },
    }),
    state: Option.match(Array.head(listing.states), {
      onNone: Function.constNull,
      onSome: (first) => {
        return first.state;
      },
    }),
  };

  return entry;
});

/**
 * The entry of an issue where it is in the list, none where it is in another.
 */
const entryIn = (lists: Lists, list: QueueList) => {
  return (issue: Issue) => {
    if (classifyIssue(issue, lists.owner) !== list) {
      return Result.failVoid;
    }

    return Result.succeed(entryOf(issue, lists.owner));
  };
};

/**
 * The issues of the list, as entries in the order of the queue.
 */
const entriesOf = (lists: Lists, list: QueueList) => {
  return pipe(lists.issues, Array.filterMap(entryIn(lists, list)), Array.sort(entryOrder));
};

/**
 * The open queue of a repository's issues: each issue in the one list it belongs to (`classifyIssue`); the issues in
 * progress carry their state and claim, read from their comments, and nothing else is read from the others.
 */
const listedQueue = Effect.fn('listedQueue')(function* (lists: Lists) {
  const inProgress = yield* Effect.forEach(
    Array.filter(lists.issues, (issue) => {
      return classifyIssue(issue, lists.owner) === 'inProgress';
    }),
    (issue) => {
      return inProgressEntryOf(lists, issue);
    },
    {
      concurrency: 1,
    },
  );

  const queue: Queue = {
    inProgress: Array.sort(inProgress, entryOrder),
    ready: entriesOf(lists, 'ready'),
    status: 'open',
    untriaged: entriesOf(lists, 'untriaged'),
    waitingForOwner: entriesOf(lists, 'waitingForOwner'),
  };

  return queue;
});

/**
 * The open issues of a repository, pull requests left out: the issues list holds both.
 */
const openIssuesOf = Effect.fn('openIssuesOf')(function* (repository: string) {
  const listed = yield* readStableListing({
    decode: decodeIssues,
    idOf: (issue) => {
      return issue.number;
    },
    path: `repos/${repository}/issues?state=open`,
  });

  return Array.filter(listed, (issue) => {
    return Predicate.isUndefined(issue.pull_request);
  });
});

/**
 * The open issues of a repository as the lists an agent works through: where any open issue has the label
 * `agent-pause`, only the numbers of those; otherwise each issue in the one list it belongs to.
 */
export const openQueue = Effect.fn('openQueue')(function* (repository: string) {
  const gitHub = yield* GitHub;
  const issues = yield* openIssuesOf(repository);

  const pausing = Array.filter(issues, (issue) => {
    return hasLabel(issue, AGENT_PAUSE_LABEL);
  });

  if (Array.isReadonlyArrayNonEmpty(pausing)) {
    const paused: Queue = {
      pausedBy: Array.sort(
        Array.map(pausing, (issue) => {
          return issue.number;
        }),
        Order.Number,
      ),
      status: 'paused',
    };

    return paused;
  }

  const repositoryRecord = yield* gitHub.read(`repos/${repository}`, decodeRepository);

  return yield* listedQueue({
    issues,
    owner: repositoryRecord.owner.login,
    repository,
  });
});
