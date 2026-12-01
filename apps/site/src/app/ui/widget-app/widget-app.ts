import { Subscription } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Function, Option, Stream } from 'effect';

import { WidgetAppCard } from '#src/app/ui/widget-app/widget-app-card.ts';
import { WidgetAppMessage, WidgetAppModel } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { cardOf } from '#src/app/ui/widget-app/widget-app-state.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';

import styles from '#src/app/ui/widget-app/widget-app.module.css';

/**
 * The tool results the MCP Apps host sends, as the widget's messages, for as long as the widget runs: the bridge opens
 * the conversation with the host when the stream starts, which a Subscription does in the browser only.
 */
const TOOL_RESULTS = Subscription.make(
  'ToolResults',
  Stream.unwrap(
    McpAppsBridge.useSync((mcpAppsBridge) => {
      return mcpAppsBridge.toolResults;
    }),
  ).pipe(
    Stream.map((result) => {
      return WidgetAppMessage.ReceivedToolResult({
        result,
      });
    }),
  ),
);

/**
 * The widget a ChatGPT conversation shows for a Studio tool result, mounted client-only in the host's sandboxed frame:
 * it hears the tool result over the MCP Apps bridge and draws it as a card (`WidgetAppCard`). It only shows; every
 * change goes through the conversation.
 */
export const WidgetApp = Html.component({
  message: WidgetAppMessage,
  model: WidgetAppModel,
  name: 'WidgetApp',
}).make({
  init: Function.constant({
    result: Option.none(),
  }),
  subscriptions: () => {
    return [TOOL_RESULTS];
  },
  update: {
    ReceivedToolResult: ($, { result }) => {
      return $.evolve({
        result: Option.some(result),
      });
    },
  },
  view: (h, model) => {
    return h.main.class(styles.widget).children(
      WidgetAppCard(h, {
        props: cardOf(model),
      }),
    );
  },
});
