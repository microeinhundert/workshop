import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { DraftCardSchema } from '#src/features/drafts/model/draft-card.ts';
import { UploadStageIdSchema } from '#src/features/drafts/model/stage-catalog.ts';
import { UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { ResultCardSchema } from '#src/features/results/model/result-card.ts';
import { SnapshotCardSchema } from '#src/features/snapshots/model/snapshot-card.ts';
import { ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * What the widget is told: the host sent the result of the tool call it shows, the user asked to open a link or chose
 * a photo to upload, and the upload saved the photo or failed.
 */
export const WidgetAppMessage = UiSchema.TaggedEnum({
  ChoseUploadFiles: {
    files: Schema.Array(Schema.instanceOf(File)),
  },
  FailedUploadPhoto: {
    message: Schema.String,
  },
  ReceivedToolResult: {
    result: ToolResultSchema,
  },
  RequestedOpenLink: {
    url: Schema.String,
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
 * What the widget holds: the latest tool result, none until the host sends the first, and where its photo upload
 * stands.
 */
export const WidgetAppModel = Schema.Struct({
  result: Schema.Option(ToolResultSchema),
  upload: UploadStatusSchema,
});

/**
 * The cards the widget can draw, one per kind of tool result it shows, each decoded from the result's `_meta`: the draft
 * card shows the draft its tool result carries, the result card the generated images, the snapshot card the snapshots
 * shown for the person to choose among. Each further kind of card is a
 * member here, with its own case in `WidgetAppCard` and its own decoder in `cardOf`.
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
