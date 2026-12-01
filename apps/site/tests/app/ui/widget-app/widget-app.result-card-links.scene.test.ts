// @vitest-environment happy-dom

import { Locator } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { Effect } from 'effect';

import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';
import { widgetSceneShowing } from '#tests/helpers/widget-scenes.ts';

/**
 * The scene of the widget showing a finished image whose links are the given ones.
 */
const widgetShowingLinks = (detailsUrl: string, downloadUrl: string) => {
  return widgetSceneShowing({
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
  });
};

/**
 * The buttons of the card.
 */
const BUTTONS = Locator.tag('button');

layer(McpAppsBridge.layerTest)('Widget result card links scenes', (it) => {
  it.effect('offers no button for a link on another origin', () => {
    return Effect.gen(function* () {
      const scene = yield* widgetShowingLinks('https://evil.example/results/draft-1/request-1', `${STUDIO_ORIGIN}/download/draft-1/request-1`);

      scene.expect(BUTTONS).toHaveCount(1);
    });
  });

  it.effect('offers no button for a link that is not https', () => {
    return Effect.gen(function* () {
      const scene = yield* widgetShowingLinks('http://flux-compose-studio.freecoast8.chatgpt.site/results/draft-1/request-1', 'file:///etc/passwd');

      scene.expect(BUTTONS).toBeAbsent();
    });
  });
});
