// @vitest-environment happy-dom

import { BrowserHost } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { settled } from '@studio/test-kit/features/views/lib/component-views.ts';
import { Effect, MutableRef, Predicate } from 'effect';

import { WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import { windowBridge } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';
import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';
import { documentContainer } from '#tests/helpers/document-container.ts';
import { postedMethods } from '#tests/helpers/posted-methods.ts';
import { sendFromHost } from '#tests/helpers/sent-from-host.ts';

/**
 * The host frame the widget speaks to, over the test window's message channel.
 */
const hostFrame = windowBridge(globalThis);

/**
 * The widget showing a finished image whose links are the given ones, once the card has drawn it.
 */
const widgetShowingLinks = Effect.fnUntraced(function* (detailsUrl: string, downloadUrl: string) {
  const posted = yield* postedMethods;
  const container = yield* documentContainer;

  yield* BrowserHost.mountEffect(WidgetApp, {}, container);
  yield* settled(() => {
    return MutableRef.get(posted).includes('ui/initialize');
  });

  yield* sendFromHost({
    jsonrpc: '2.0',
    method: 'ui/notifications/tool-result',
    params: {
      _meta: {
        'studio/resultCard': {
          images: [
            {
              detailsUrl,
              downloadUrl,
              requestId: 'request-1',
              status: 'Ready',
            },
          ],
        },
      },
      structuredContent: {
        status: 'Ready',
      },
    },
  });

  yield* settled(() => {
    return Predicate.isNotNull(container.querySelector('article'));
  });

  return container;
});

describe('Widget result card links', () => {
  it.live('offers no button for a link on another origin', () => {
    return Effect.gen(function* () {
      const container = yield* widgetShowingLinks('https://evil.example/results/draft-1/request-1', `${STUDIO_ORIGIN}/download/draft-1/request-1`);

      assert.strictEqual(container.querySelectorAll('button').length, 1);
    }).pipe(Effect.provideService(McpAppsBridge, hostFrame));
  });

  it.live('offers no button for a link that is not https', () => {
    return Effect.gen(function* () {
      const container = yield* widgetShowingLinks('http://flux-compose-studio.freecoast8.chatgpt.site/results/draft-1/request-1', 'file:///etc/passwd');

      assert.strictEqual(container.querySelectorAll('button').length, 0);
    }).pipe(Effect.provideService(McpAppsBridge, hostFrame));
  });
});
