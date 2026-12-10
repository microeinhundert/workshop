import { UiSchema } from '@effect/ui';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Schema } from 'effect';

import { SnapshotAssessmentDraftSchema, SnapshotAssessmentStatusSchema, SnapshotFavoriteSchema, SnapshotNotesSchema, SnapshotRatingSchema } from '#src/features/snapshots/model/snapshot-choices.ts';

/**
 * Props of the assessment: the snapshot it rates, the favorite saved under it when it mounts (the Model holds what the
 * person changes from there), none while the snapshot is none, and how the last save of its rating and notes stands,
 * which the page that saves them owns.
 */
export const SnapshotAssessmentProps = Schema.Struct({
  id: SnapshotIdSchema,
  initialFavorite: Schema.Option(SnapshotFavoriteSchema),
  status: SnapshotAssessmentStatusSchema,
});

/**
 * What the assessment holds of what the person did: the rating they picked (none until they pick one) and the notes
 * they typed.
 */
export const SnapshotAssessmentModel = Schema.Struct({
  notes: SnapshotNotesSchema,
  rating: Schema.Option(SnapshotRatingSchema),
});

/**
 * What happens in the assessment: the person picked a rating (picking the one held takes it back), typed notes or
 * pressed to save them.
 */
export const SnapshotAssessmentMessage = UiSchema.TaggedEnum({
  ClickedSaveNotes: {},
  PickedRating: {
    rating: SnapshotRatingSchema,
  },
  UpdatedNotes: {
    notes: Schema.String,
  },
});

/**
 * What the assessment tells the page that holds it: the person asks to save the rating and notes they left, which the
 * page saves, so the save outlives the lightbox that shows the assessment.
 */
export const SnapshotAssessmentEvents = UiSchema.TaggedEnum({
  RequestedSave: SnapshotAssessmentDraftSchema.fields,
});
