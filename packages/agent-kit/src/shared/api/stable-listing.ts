import { Array, Effect, Function, Number, Order, pipe } from 'effect';

import { type AnswerDecoder, GitHub } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';

/**
 * How many items a page of a listing holds at most: it mirrors the reader's `per_page=100` in `GitHub`
 * (`src/shared/api/github.ts`, which does not export it). A listing of that many items or more spans more than one
 * page.
 */
const PAGE_SIZE = 100;

/**
 * How many times a listing that spans pages is read again where its ids changed between two reads.
 */
const MOST_REREADS = 3;

/**
 * Whether two lists of ids are the same.
 */
const isSameIds = Array.makeEquivalence(Number.Equivalence);

/**
 * What a stable listing needs: the path of the list, the decoder of one page and the id of an item.
 */
export interface StableRequest<Item> {
  readonly decode: AnswerDecoder<readonly Item[]>;
  readonly idOf: (item: Item) => number;
  readonly path: string;
}

/**
 * The ids of a listing's items, in ascending order.
 */
const idsOf = <Item>(request: StableRequest<Item>, items: readonly Item[]) => {
  return pipe(items, Array.map(request.idOf), Array.sort(Order.Number));
};

/**
 * Every item of the list, the pages read one after the other.
 */
const listOnce = <Item>(request: StableRequest<Item>) => {
  return GitHub.use((gitHub) => {
    return gitHub.pages({
      decode: request.decode,
      itemsOf: Function.identity,
      path: request.path,
    });
  });
};

/**
 * Reads a listing again until two reads in a row hold the same ids, at most `left` more times: an item deleted or moved
 * out of the list while the pages are read shifts the items after it to the page before, where the reader never looks
 * again.
 */
const rereadUntilStable = <Item>(request: StableRequest<Item>, previous: readonly Item[], left: number): Effect.Effect<readonly Item[], GitHubFailed, GitHub> => {
  return Effect.flatMap(listOnce(request), (next) => {
    if (isSameIds(idsOf(request, previous), idsOf(request, next))) {
      return Effect.succeed(next);
    }

    if (left <= 1) {
      return Effect.fail(
        GitHubFailed.make({
          message: `${request.path} kept changing over ${MOST_REREADS + 1} reads: try again.`,
        }),
      );
    }

    return rereadUntilStable(request, next, left - 1);
  });
};

/**
 * Every item of a list as one consistent listing: read once where the list is one page, otherwise until two reads in a
 * row hold the same ids, since a delete during the read can hide an item.
 */
export const readStableListing = <Item>(request: StableRequest<Item>) => {
  return Effect.filterOrElse(
    listOnce(request),
    (first) => {
      return first.length < PAGE_SIZE;
    },
    (first) => {
      return rereadUntilStable(request, first, MOST_REREADS);
    },
  );
};
