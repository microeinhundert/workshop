import { Subscription } from '@effect/ui';
import { HtmlScene } from '@effect/ui/html/testing';
import { Effect } from 'effect';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { TOOL_RESULTS_SUBSCRIPTION, WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import type { ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';

/**
 * The key of the Subscription through which the widget hears the host's tool results.
 */
export const TOOL_RESULTS = Subscription.keyOf(TOOL_RESULTS_SUBSCRIPTION);

/**
 * The widget as a scene that opens links on the origin and, where the host lets it, uploads files, before the host has
 * sent any tool result.
 */
export const waitingWidgetSceneAt = (origin: string, canUpload = true) => {
  return HtmlScene.make(WidgetApp, {
    canUpload,
    origin,
  });
};

/**
 * The widget as a scene on the Studio's own origin, before the host has sent any tool result.
 */
export const waitingWidgetScene = waitingWidgetSceneAt(STUDIO_ORIGIN);

/**
 * The message the widget is sent when the host delivers a tool result.
 */
export const receivedToolResult = (result: typeof ToolResultSchema.Type) => {
  return WidgetAppMessage.ReceivedToolResult({
    result,
  });
};

/**
 * The widget as a scene once the host has sent the given tool result, opening links on the origin and uploading files
 * unless the host cannot.
 */
export const widgetSceneShowing = Effect.fn('widgetSceneShowing')(function* (result: typeof ToolResultSchema.Type, origin: string = STUDIO_ORIGIN, canUpload: boolean = true) {
  const scene = yield* waitingWidgetSceneAt(origin, canUpload);

  return scene.subscription(TOOL_RESULTS, receivedToolResult(result));
});
