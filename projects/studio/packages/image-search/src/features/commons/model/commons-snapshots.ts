import { Array, Option, Order, pipe, Record } from 'effect';

import type { CommonsImageInfo, CommonsPage, CommonsSearchResponse } from '#src/features/commons/model/commons-responses.ts';
import { isImageFile, snapshotFacts, thumbnailOf } from '#src/features/commons/model/commons-snapshot-facts.ts';
import type { ProviderPage } from '#src/shared/model/snapshot-provider.ts';
import { type Snapshot, SnapshotSchema } from '#src/shared/model/snapshot.ts';

/**
 * A file's information as a snapshot: none for a file that is not an image, for one without a preview on an allowed
 * host, or for one whose data is no snapshot (a file without extent, say).
 */
const snapshotOf = (page: CommonsPage, info: CommonsImageInfo): Option.Option<Snapshot> => {
  return pipe(
    Option.liftPredicate(info, isImageFile),
    Option.flatMap(thumbnailOf),
    Option.flatMap((thumbnail) => {
      return SnapshotSchema.makeOption({
        ...snapshotFacts(page, info),
        thumbnail,
      });
    }),
  );
};

/**
 * The order of a search's pages: their place among its results.
 */
const BY_INDEX = Order.mapInput(Order.Number, (page: CommonsPage) => {
  return page.index ?? 0;
});

/**
 * A continuation parameter as text, as the next request passes it back.
 */
const continuationText = (value: number | string) => {
  return `${value}`;
};

/**
 * A search's answer as one page of candidates, in the search's order, where its results continue and how many of its
 * files were unreadable.
 */
export const commonsPage = (response: CommonsSearchResponse): ProviderPage => {
  const pages = Array.sort(response.query?.pages ?? [], BY_INDEX);

  const files = Array.flatMap(pages, (page) => {
    return Array.map(Array.take(page.imageinfo ?? [], 1), (info) => {
      return snapshotOf(page, info);
    });
  });

  const candidates = Array.getSomes(files);

  return {
    candidates,
    continuation: Option.map(Option.fromUndefinedOr(response.continue), (continuation) => {
      return Record.map(
        Record.getSomes({
          continue: Option.some(continuation.continue),
          gsroffset: Option.fromUndefinedOr(continuation.gsroffset),
        }),
        continuationText,
      );
    }),
    unreadable: files.length - candidates.length,
  };
};
