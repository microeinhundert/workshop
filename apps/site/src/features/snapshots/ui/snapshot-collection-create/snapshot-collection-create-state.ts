import { Array, Option } from 'effect';

import type { HeldCollectionSchema } from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create-messages.ts';
import type { SnapshotCollectionId } from '#src/shared/model/identifiers.ts';

/**
 * The id the form asks for the collection of a name under, none when it has to mint one: it holds no collection, the
 * name is another than the one it holds the id for, or the id it holds is listed already, which means its collection
 * was made.
 */
export const heldIdFor = (held: Option.Option<typeof HeldCollectionSchema.Type>, name: string, listedIds: readonly SnapshotCollectionId[]): Option.Option<SnapshotCollectionId> => {
  return Option.flatMap(
    Option.filter(held, (collection) => {
      return collection.name === name && !Array.contains(listedIds, collection.id);
    }),
    (collection) => {
      return Option.some(collection.id);
    },
  );
};
