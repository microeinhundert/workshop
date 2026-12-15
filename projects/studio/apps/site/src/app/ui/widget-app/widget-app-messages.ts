import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { DraftCardSchema } from '#src/features/drafts/model/draft-card.ts';
import { GenerationModeAnswerSchema } from '#src/features/drafts/model/generation-mode.ts';
import { UploadStageIdSchema } from '#src/features/drafts/model/stage-catalog.ts';
import { UploadSlotSchema } from '#src/features/drafts/model/upload-slot.ts';
import { UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { ResultCardSchema } from '#src/features/results/model/result-card.ts';
import { SnapshotCardSchema } from '#src/features/snapshots/model/snapshot-card.ts';
import { ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * What the widget is told: the host sent the result of the tool call it shows, the user asked to open a link, chose a
 * generation mode or chose a photo to upload, the chosen photo was read for its preview, the save of the mode or the
 * photo succeeded or failed or has taken longer than the card waits quietly, and a poll of the generation its result
 * card tracks answered or could not be made.
 */
export const WidgetAppMessage = UiSchema.TaggedEnum({
  ChoseMode: {
    mode: GenerationModeAnswerSchema,
  },
  ChoseUploadFiles: {
    files: Schema.Array(Schema.instanceOf(File)),
    slot: UploadSlotSchema,
  },
  FailedChooseMode: {
    message: Schema.String,
  },
  FailedTrackGeneration: {},
  FailedUploadPhoto: {
    message: Schema.String,
  },
  LoadedPhotoPreview: {
    preview: Schema.String,
  },
  ReceivedToolResult: {
    result: ToolResultSchema,
  },
  RequestedOpenLink: {
    url: Schema.String,
  },
  SlowedSave: {},
  SucceededChooseMode: {
    result: ToolResultSchema,
  },
  SucceededTrackGeneration: {
    result: ToolResultSchema,
  },
  SucceededUploadPhoto: {
    result: ToolResultSchema,
  },
});

/**
 * What the widget is mounted with: the origin it opens links on, which the server wrote into the HTML it was served,
 * and whether the host lets it upload files.
 */
export const WidgetAppProps = Schema.Struct({
  canUpload: Schema.Boolean,
  origin: Schema.String,
});

/**
 * The cards the widget can draw, one per kind of tool result it shows, each decoded from the result's `_meta`: the
 * draft card shows the draft its tool result carries, the result card the generated images, the snapshot card the
 * snapshots shown for the person to choose among. Each further kind of card is a member here, with its own case in
 * `WidgetAppCard` and its own decoder in `cardOf`.
 */
export const WidgetCard = UiSchema.TaggedEnum({
  DraftCard: {
    card: DraftCardSchema,
  },
  ResultCard: {
    card: ResultCardSchema,
  },
  SnapshotCard: {
    card: SnapshotCardSchema,
  },
});

/**
 * What the widget holds: the card the latest tool result is shown as, decoded once when the result arrives (`cardOf`),
 * none until the host sends the first result or while the latest is one no card shows, and where the save of its draft
 * card stands, the upload of a photo or the choice of a mode.
 */
export const WidgetAppModel = Schema.Struct({
  card: Schema.Option(WidgetCard),
  resultDuringSave: Schema.Boolean,
  upload: UploadStatusSchema,
});

/**
 * The thumbnails of a draft the widget shows the model, as its draft card carries them: scene first, then person.
 */
export const ThumbnailShareSchema = Schema.Struct({
  draftId: DraftIdSchema,
  thumbnails: DraftCardSchema.fields.thumbnails,
});

/**
 * What the widget records in its widget state of the thumbnails it showed the model, which only the widget sees and the
 * host hands back when it mounts the widget again: the draft, and the role and byte length of each thumbnail.
 */
export const SharedThumbnailsSchema = Schema.Struct({
  draftId: DraftIdSchema,
  thumbnails: Schema.Array(
    Schema.Struct({
      bytes: Schema.Int,
      role: UploadStageIdSchema,
    }),
  ),
});
