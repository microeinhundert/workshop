import { Option } from 'effect';

import type { HeldCollectionSchema, SnapshotCollectionCreateModel } from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create-messages.ts';
import type { SnapshotCollectionId } from '#src/shared/model/identifiers.ts';

/**
 * The id the form asks for the collection of a name under, none when it has to mint one: it holds no collection, or
 * the name is another than the one it holds the id for. The id is sent again even when its collection is listed, since
 * a creation under an id that exists changes nothing.
 */
export const heldIdFor = (held: Option.Option<typeof HeldCollectionSchema.Type>, name: string): Option.Option<SnapshotCollectionId> => {
  return Option.map(
    Option.filter(held, (collection) => {
      return collection.name === name;
    }),
    (collection) => {
      return collection.id;
    },
  );
};

/**
 * The Model history restores: the form's own, but for a mint under way, whose answer a Back or a reload does not bring,
 * so the form is never locked waiting for it.
 */
export const restoredCreateModel = (model: typeof SnapshotCollectionCreateModel.Type): typeof SnapshotCollectionCreateModel.Type => {
  return {
    ...model,
    minting: false,
  };
};
