import { Array, Effect, Function, Number, Option, Order, pipe } from 'effect';

import { type Claim, claimMarkerOf, type State, stateOf } from '#src/features/claim/model/claim-records.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';
import { decodeIssueComments, type IssueComment, type IssueRef } from '#src/shared/model/github-issue-records.ts';
import { decodeRepository } from '#src/shared/model/github-records.ts';

/**
 * The state of an issue as its comment holds it, with the comment's id.
 */
interface StateComment {
  readonly id: number;
  readonly state: State;
}

/**
 * The claim and state comments of an issue: the claims and the states in the order of their ids, and the owner whose
 * comments they are.
 */
export interface ClaimListing {
  readonly claims: readonly Claim[];
  readonly owner: string;
  readonly states: readonly StateComment[];
}

/**
 * Orders what carries a comment's id by it.
 */
const byId = Order.mapInput(Order.Number, (entry: { readonly id: number }) => {
  return entry.id;
});

/**
 * The claims the comments hold, in the order of their ids; a comment whose marker does not decode is no claim.
 */
const claimsOf = (comments: readonly IssueComment[]): readonly Claim[] => {
  return pipe(
    comments,
    Array.map((comment) => {
      return Option.map(claimMarkerOf(comment.body), (marker) => {
        return {
          createdAt: comment.created_at,
          id: comment.id,
          run: marker.run,
          ttlMinutes: marker.ttlMinutes,
        };
      });
    }),
    Array.getSomes,
    Array.sort(byId),
  );
};

/**
 * The states the comments hold, in the order of their ids; a comment whose marker does not decode is no state.
 */
const statesOf = (comments: readonly IssueComment[]): readonly StateComment[] => {
  return pipe(
    comments,
    Array.map((comment) => {
      return Option.map(stateOf(comment.body), (state) => {
        return {
          id: comment.id,
          state,
        };
      });
    }),
    Array.getSomes,
    Array.sort(byId),
  );
};

/**
 * How many items a page of a listing holds at most, which the reader asks for (`per_page=100` in `GitHub`): a listing
 * of that many items or more spans more than one page.
 */
const PAGE_SIZE = 100;

/**
 * How many times a listing that spans pages is read again where its ids changed between two reads.
 */
const MOST_REREADS = 3;

/**
 * The ids of comments, in ascending order.
 */
const idsOf = (comments: readonly IssueComment[]) => {
  return pipe(
    comments,
    Array.map((comment) => {
      return comment.id;
    }),
    Array.sort(Order.Number),
  );
};

/**
 * Whether two lists of ids are the same.
 */
const isSameIds = Array.makeEquivalence(Number.Equivalence);

/**
 * Whether two listings hold the same comment ids.
 */
const isSameListing = (left: readonly IssueComment[], right: readonly IssueComment[]) => {
  return isSameIds(idsOf(left), idsOf(right));
};

/**
 * Every comment of an issue, the pages read one after the other.
 */
const listComments = (repository: string, issue: number) => {
  return GitHub.use((gitHub) => {
    return gitHub.pages({
      decode: decodeIssueComments,
      itemsOf: Function.identity,
      path: `repos/${repository}/issues/${issue}/comments`,
    });
  });
};

/**
 * Reads a listing again until two reads in a row hold the same ids, at most `left` more times: a comment deleted while
 * the pages are read shifts the comments after it to the page before, where the reader never looks again.
 */
const rereadUntilStable = (ref: IssueRef, previous: readonly IssueComment[], left: number): Effect.Effect<readonly IssueComment[], GitHubFailed, GitHub> => {
  return Effect.flatMap(listComments(ref.repository, ref.issue), (next) => {
    if (isSameListing(previous, next)) {
      return Effect.succeed(next);
    }

    if (left <= 1) {
      return Effect.fail(
        GitHubFailed.make({
          message: `The comments of issue #${ref.issue} of ${ref.repository} kept changing over ${MOST_REREADS + 1} reads: try again.`,
        }),
      );
    }

    return rereadUntilStable(ref, next, left - 1);
  });
};

/**
 * The comments of an issue as one consistent listing: read once where the listing is one page, otherwise until two
 * reads in a row hold the same comment ids (`rereadUntilStable`), since a delete during the read can hide a comment.
 */
const readComments = Effect.fn('readComments')(function* (repository: string, issue: number) {
  const first = yield* listComments(repository, issue);

  if (first.length < PAGE_SIZE) {
    return first;
  }

  return yield* rereadUntilStable(
    {
      issue,
      repository,
    },
    first,
    MOST_REREADS,
  );
});

/**
 * The claim and state comments of an issue: only the repository owner's comments count, so a marker in anyone else's
 * comment is ignored (a comment of an account that is gone has no user, and counts as anyone else's). The states are in
 * the order of their ids, of which the lowest is the one state comment of the issue.
 */
export const readClaimCommentsBy = Effect.fn('readClaimCommentsBy')(function* (owner: string, repository: string, issue: number) {
  const comments = yield* readComments(repository, issue);

  const owned = Array.filter(comments, (comment) => {
    return comment.user?.login === owner;
  });

  const listing: ClaimListing = {
    claims: claimsOf(owned),
    owner,
    states: statesOf(owned),
  };

  return listing;
});

/**
 * The claim and state comments of an issue, where the owner of the repository is read first.
 */
export const readClaimComments = Effect.fn('readClaimComments')(function* (repository: string, issue: number) {
  const gitHub = yield* GitHub;
  const repositoryRecord = yield* gitHub.read(`repos/${repository}`, decodeRepository);

  return yield* readClaimCommentsBy(repositoryRecord.owner.login, repository, issue);
});
