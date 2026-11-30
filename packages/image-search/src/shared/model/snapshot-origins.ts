import { LookupTable } from '@studio/effect-kit';
import { Array, Option, Order, pipe, Struct } from 'effect';

import type { SnapshotId, SnapshotProviderName } from '#src/shared/model/snapshot-id.ts';
import type { Snapshot, SnapshotOrigin } from '#src/shared/model/snapshot.ts';

/**
 * How much each provider's record is trusted when two providers list the same photograph: Commons states the capture
 * date, the camera and the authenticity from the file's own metadata, which an aggregator never does, so a lower rank
 * wins.
 */
const RANKS = LookupTable.make<SnapshotProviderName, number>({
  commons: 0,
  flickr: 2,
  openverse: 1,
});

/**
 * The rank of a provider's record, a lower rank winning.
 */
const rankOf = (provider: SnapshotProviderName) => {
  return LookupTable.get(RANKS, provider);
};

/**
 * Orders origins, the most trusted provider first.
 */
const BY_RANK = Order.mapInput(Order.Number, (origin: SnapshotOrigin) => {
  return rankOf(origin.provider);
});

/**
 * What names the origins of a photograph: its own id, provider and page, and the other origins known. A snapshot and a
 * detail are both one.
 */
export type Originated = Pick<Snapshot, 'alsoFrom' | 'id' | 'provider' | 'sourceUrl'>;

/**
 * The origin a snapshot stands for itself: its id, provider and page.
 */
export const originOf = (snapshot: Originated): SnapshotOrigin => {
  return {
    id: snapshot.id,
    provider: snapshot.provider,
    sourceUrl: snapshot.sourceUrl,
  };
};

/**
 * Every origin a snapshot is known to come from, its own first.
 */
export const originsOf = (snapshot: Originated): readonly SnapshotOrigin[] => {
  return [originOf(snapshot), ...(snapshot.alsoFrom ?? [])];
};

/**
 * The id that names the photograph's origin, whichever provider lists it: the id of its most trusted origin. A Commons
 * file and the Openverse record of the same file share it, so a gallery shows the photograph once.
 */
export const originKeyOf = (snapshot: Snapshot): SnapshotId => {
  return pipe(
    originsOf(snapshot),
    Array.sort(BY_RANK),
    Array.head,
    Option.match({
      onNone: () => {
        return snapshot.id;
      },
      onSome: (origin) => {
        return origin.id;
      },
    }),
  );
};

/**
 * The snapshot with the other's origins added to its own, each origin once and a snapshot never its own origin; the
 * snapshot keeps every other field.
 */
export const withOriginsOf = (snapshot: Snapshot, other: Snapshot): Snapshot => {
  const alsoFrom = pipe(
    [...originsOf(snapshot), ...originsOf(other)],
    Array.dedupeWith((left, right) => {
      return left.id === right.id;
    }),
    Array.filter((origin) => {
      return origin.id !== snapshot.id;
    }),
  );

  return Array.match(alsoFrom, {
    onEmpty: () => {
      return pipe(snapshot, Struct.omit(['alsoFrom']));
    },
    onNonEmpty: (origins) => {
      return Struct.assign(snapshot, {
        alsoFrom: origins,
      });
    },
  });
};

/**
 * Which of two listings of one photograph leads: the one of the more trusted provider, or the first when they tie.
 */
const leaderOf = (first: Snapshot, second: Snapshot) => {
  if (rankOf(second.provider) < rankOf(first.provider)) {
    return second;
  }

  return first;
};

/**
 * The snapshots with each photograph once, in the order each first appears: listings of one origin become the more
 * trusted provider's snapshot with every other origin kept in `alsoFrom`.
 */
export const dedupeSnapshots = (snapshots: readonly Snapshot[]): readonly Snapshot[] => {
  return Array.reduce(snapshots, Array.empty<Snapshot>(), (unique, snapshot) => {
    const key = originKeyOf(snapshot);

    return Option.match(
      Array.findFirstIndex(unique, (known) => {
        return originKeyOf(known) === key;
      }),
      {
        onNone: () => {
          return Array.append(unique, snapshot);
        },
        onSome: (index) => {
          return Array.map(unique, (known, at) => {
            if (at !== index) {
              return known;
            }

            const leader = leaderOf(known, snapshot);

            return withOriginsOf(leader, leader === known ? snapshot : known);
          });
        },
      },
    );
  });
};
