import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * What the widget is told: the host sent the result of the tool call it shows.
 */
export const WidgetAppMessage = UiSchema.TaggedEnum({
  ReceivedToolResult: {
    result: ToolResultSchema,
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
 * result card of the generated images is the next member, with its own case in `WidgetAppCard` and its own decoder in
 * `cardOf`.
 */
export const WidgetCard = UiSchema.TaggedEnum({
  DraftCard: {
    draftId: DraftIdSchema,
  },
});

/**
 * The shape of a tool result's `structuredContent` that makes it a draft: the draft's id.
 */
export const DraftContentSchema = Schema.Struct({
  id: DraftIdSchema,
});
