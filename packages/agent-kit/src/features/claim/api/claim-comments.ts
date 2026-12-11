import { Array, Effect, Option, Order, pipe } from 'effect';

import { type Claim, claimMarkerOf, type State, stateOf } from '#src/features/claim/model/claim-records.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { readStableListing } from '#src/shared/api/stable-listing.ts';
import { decodeIssueComments, type IssueComment } from '#src/shared/model/github-issue-records.ts';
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
 * The comments of an issue as one consistent listing (`readStableListing`).
 */
const readComments = (repository: string, issue: number) => {
  return readStableListing({
    decode: decodeIssueComments,
    idOf: (comment) => {
      return comment.id;
    },
    path: `repos/${repository}/issues/${issue}/comments`,
  });
};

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
