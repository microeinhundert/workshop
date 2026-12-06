import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { DraftCardSchema } from '#src/features/drafts/model/draft-card.ts';
import { ResultCardSchema } from '#src/features/results/model/result-card.ts';
import { SnapshotCardSchema } from '#src/features/snapshots/model/snapshot-card.ts';
import { ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';

/**
 * What the widget is told: the host sent the result of the tool call it shows.
 */
export const WidgetAppMessage = UiSchema.TaggedEnum({
  ReceivedToolResult: {
    result: ToolResultSchema,
  },
  RequestedOpenLink: {
    url: Schema.String,
  },
});

/**
 * What the widget is mounted with: the origin it opens links on, which the server wrote into the HTML it was served.
 */
export const WidgetAppProps = Schema.Struct({
  origin: Schema.String,
});

/**
 * What the widget holds: the latest tool result the host sent, none until the first arrives.
 */
export const WidgetAppModel = Schema.Struct({
  result: Schema.Option(ToolResultSchema),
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
