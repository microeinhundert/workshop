import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * Props of the form that makes a collection: the ids of the collections that are listed, which tell it that a collection
 * it asked for was made.
 */
export const SnapshotCollectionCreateProps = Schema.Struct({
  listedIds: Schema.Array(SnapshotCollectionIdSchema),
});

/**
 * The collection a person is making: the id minted for it and the name it was asked for under.
 */
export const HeldCollectionSchema = Schema.Struct({
  id: SnapshotCollectionIdSchema,
  name: Schema.String,
});

/**
 * What the form holds of what the person did: the collection it asked for (`held`), none until they submit a name, and
 * whether the id of one is being minted. The id stays through a failed try, so a try again with the same name asks for
 * the same collection; another name asks for a new one. The page keys the form by the collection it last saw made, so
 * the next one starts fresh.
 */
export const SnapshotCollectionCreateModel = Schema.Struct({
  held: Schema.Option(HeldCollectionSchema),
  minting: Schema.Boolean,
});

/**
 * What happens in the form: the person submitted a name, and the id of the collection it makes was minted.
 */
export const SnapshotCollectionCreateMessage = UiSchema.TaggedEnum({
  CompletedMintCollectionId: {
    id: SnapshotCollectionIdSchema,
    name: Schema.String,
  },
  SubmittedName: {
    name: Schema.String,
  },
});

/**
 * What the form asks of the page that holds it: to make the collection, which the page saves, so the save outlives the
 * form.
 */
export const SnapshotCollectionCreateEvents = UiSchema.TaggedEnum({
  RequestedCollection: {
    change: SnapshotCollectionChoiceSchema,
  },
});
