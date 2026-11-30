import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * Props of the form that makes a collection: none, since its state is its own.
 */
export const SnapshotCollectionCreateProps = Schema.Struct({});

/**
 * What the form holds of what the person did: the id minted for the collection they are making, none until they submit
 * a name. The id stays through a failed try, so a try again asks for the same collection; the page keys the form by
 * the number of collections, so a collection that was made starts the next one fresh.
 */
export const SnapshotCollectionCreateModel = Schema.Struct({
  id: Schema.Option(SnapshotCollectionIdSchema),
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
