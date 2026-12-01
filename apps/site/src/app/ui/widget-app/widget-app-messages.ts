import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { DraftCardSchema } from '#src/features/drafts/model/draft-card.ts';
import { ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';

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
 * The cards the widget can draw, one per kind of tool result it shows. The draft card shows the draft its tool result
 * carries in `_meta`; each further kind of card is a member here, with its own case in `WidgetAppCard` and its own decoder
 * in `cardOf`.
 */
export const WidgetCard = UiSchema.TaggedEnum({
  DraftCard: {
    card: DraftCardSchema,
  },
});
