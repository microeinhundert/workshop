import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { ResultCardSchema } from '#src/features/results/model/result-card.ts';
import { ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';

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
 * What the widget holds: the latest tool result the host sent, none until the first arrives.
 */
export const WidgetAppModel = Schema.Struct({
  result: Schema.Option(ToolResultSchema),
});

/**
 * The cards the widget can draw, one per kind of tool result it shows. The draft card shows a draft's id for now; the
 * result card shows the generated images a tool result's `_meta` carries.
 */
export const WidgetCard = UiSchema.TaggedEnum({
  DraftCard: {
    draftId: DraftIdSchema,
  },
  ResultCard: {
    card: ResultCardSchema,
  },
});

/**
 * The shape of a tool result's `structuredContent` that makes it a draft: the draft's id.
 */
export const DraftContentSchema = Schema.Struct({
  id: DraftIdSchema,
});
