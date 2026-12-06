// @vitest-environment happy-dom

import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';
import { widgetSceneShowing } from '#tests/helpers/widget-scenes.ts';

/**
 * The scene of the widget showing a finished image whose links are the given ones.
 */
const widgetShowingLinks = (detailsUrl: string, downloadUrl: string, origin: string = STUDIO_ORIGIN) => {
  return widgetSceneShowing(
    {
      _meta: {
        'studio/resultCard': {
          images: [
            {
              detailsUrl,
              downloadUrl,
              draftId: 'draft-1',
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
    origin,
  );
};

/**
 * The buttons of the card.
 */
const BUTTONS = Locator.tag('button');

describe('Widget result card links scenes', () => {
  it.effect('offers both buttons for links on the origin the widget was served with, and no result card field names one', () => {
    return Effect.gen(function* () {
      const scene = yield* widgetShowingLinks('https://studio.example.org/results/draft-1/request-1', 'https://studio.example.org/download/draft-1/request-1', 'https://studio.example.org');

      scene.expect(BUTTONS).toHaveCount(2);
    });
  });

  it.effect('offers no button for links on the Studio origin when the widget was served with another', () => {
    return Effect.gen(function* () {
      const scene = yield* widgetShowingLinks(`${STUDIO_ORIGIN}/results/draft-1/request-1`, `${STUDIO_ORIGIN}/download/draft-1/request-1`, 'https://studio.example.org');

      scene.expect(BUTTONS).toBeAbsent();
    });
  });

  it.effect('offers no button for http or userinfo links on the configured host', () => {
    return Effect.gen(function* () {
      const scene = yield* widgetShowingLinks('http://studio.example.org/results/draft-1/request-1', 'https://user:secret@studio.example.org/download/draft-1/request-1', 'https://studio.example.org');

      scene.expect(BUTTONS).toBeAbsent();
    });
  });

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
