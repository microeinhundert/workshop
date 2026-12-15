import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { SnapshotCollectionSchema } from '#src/features/snapshots/model/snapshot-collections.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';
import { targetedConfirmationSchema } from '#src/shared/model/targeted-confirmation.ts';

/**
 * Props of the collection's tools: the collection they are for, with its size, which the deletion's warning names.
 */
export const SnapshotCollectionToolsProps = Schema.Struct({
  collection: SnapshotCollectionSchema,
});

/**
 * What the tools hold of what the person did: where the dialog that asks before the collection is deleted stands
 * (`deletion`: closed or asking about the collection it was opened on, since the deletion it confirms is the page's to
 * run), and the name they typed for the collection, none until they type one (the form shows the collection's own
 * name).
 */
export const SnapshotCollectionToolsModel = Schema.Struct({
  deletion: targetedConfirmationSchema(SnapshotCollectionIdSchema),
  name: Schema.Option(Schema.String),
});

/**
 * What happens in the tools: the person typed a name or submitted it, asked to delete the collection, kept it, or
 * confirmed.
 */
export const SnapshotCollectionToolsMessage = UiSchema.TaggedEnum({
  ClickedConfirmDelete: {},
  ClickedDelete: {},
  KeptCollection: {},
  SubmittedName: {},
  UpdatedName: {
    name: Schema.String,
  },
});

/**
 * What the tools ask of the page that holds them: a change of the collections, to rename the collection or to delete it
 * with its snapshots, which the page saves, so the save outlives the dialog.
 */
export const SnapshotCollectionToolsEvents = UiSchema.TaggedEnum({
  RequestedCollection: {
    change: SnapshotCollectionChoiceSchema,
  },
});
