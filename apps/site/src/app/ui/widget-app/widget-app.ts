import { Command, Component, Subscription } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Function, Option, Schema, Stream } from 'effect';

import { WidgetAppCard } from '#src/app/ui/widget-app/widget-app-card.ts';
import { openSiteLink } from '#src/app/ui/widget-app/widget-app-commands.ts';
import { WidgetAppMessage, WidgetAppModel } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { cardOf } from '#src/app/ui/widget-app/widget-app-state.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';

import styles from '#src/app/ui/widget-app/widget-app.module.css';

/**
 * The name of the Subscription through which the widget hears the host's tool results.
 */
export const TOOL_RESULTS_SUBSCRIPTION = 'ToolResults';

/**
 * The tool results the MCP Apps host sends, as the widget's messages, for as long as the widget runs: the bridge opens
 * the conversation with the host when the stream starts, which a Subscription does in the browser only.
 */
const TOOL_RESULTS = Subscription.make(
  TOOL_RESULTS_SUBSCRIPTION,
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
 * Asks the MCP Apps host to open a URL in the user's browser, through `openSiteLink`, which refuses any URL off the
 * origin of the result card the link belongs to. The widget takes no action on the host's answer, so the command is silent.
 */
export class OpenLink extends Command.Service<OpenLink>()('@studio/site/app/ui/widget-app/widget-app/OpenLink', {
  args: {
    origin: Schema.String,
    url: Schema.String,
  },
}) {
  /**
   * The command answered by the MCP Apps bridge.
   */
  static readonly layer = this.toLayer(
    McpAppsBridge.useSync((mcpAppsBridge) => {
      return ({ origin, url }) => {
        return openSiteLink(mcpAppsBridge, origin, url);
      };
    }),
  );
}

/**
 * The widget a ChatGPT conversation shows for a Studio tool result, mounted client-only in the host's sandboxed frame:
 * it hears the tool result over the MCP Apps bridge and draws it as a card (`WidgetAppCard`). It only shows; every
 * change goes through the conversation, and the one thing it asks of the host is to open a link.
 */
export const WidgetApp = Html.component({
  message: WidgetAppMessage,
  model: WidgetAppModel,
  name: 'WidgetApp',
})
  .make({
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
      RequestedOpenLink: ($, { origin, url }) => {
        return $.run(
          OpenLink.make({
            origin,
            url,
          }),
        );
      },
    },
    view: (h, model) => {
      return h.main.class(styles.widget).children(
        WidgetAppCard(h, {
          onOpenLink: (origin, url) => {
            return WidgetAppMessage.RequestedOpenLink({
              origin,
              url,
            });
          },
          props: cardOf(model),
        }),
      );
    },
  })
  .pipe(Component.provide([OpenLink.layer]));
