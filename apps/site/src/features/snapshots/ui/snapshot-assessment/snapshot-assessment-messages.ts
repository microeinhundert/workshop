import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { SnapshotFavoriteSchema, SnapshotNotesSchema, SnapshotRatingSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';

/**
 * Props of the assessment: the snapshot it rates, and the favorite saved under it, none while the snapshot is none.
 */
export const SnapshotAssessmentProps = Schema.Struct({
  favorite: Schema.Option(SnapshotFavoriteSchema),
  id: SnapshotIdSchema,
});

/**
 * What the assessment holds of what the person did: the rating they picked (none until they pick one), the notes they
 * typed, and the failure of the last save, if it failed.
 */
export const SnapshotAssessmentModel = Schema.Struct({
  failure: Schema.Option(Schema.String),
  notes: SnapshotNotesSchema,
  rating: Schema.Option(SnapshotRatingSchema),
});

/**
 * What happens in the assessment: the person picked a rating (picking the one held takes it back), typed notes or
 * pressed to save them, and a save succeeded or failed with its message.
 */
export const SnapshotAssessmentMessage = UiSchema.TaggedEnum({
  ClickedSaveNotes: {},
  FailedSaveAssessment: {
    message: Schema.String,
  },
  PickedRating: {
    rating: SnapshotRatingSchema,
  },
  SucceededSaveAssessment: {},
  UpdatedNotes: {
    notes: Schema.String,
  },
});
