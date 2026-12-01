// @vitest-environment happy-dom

import { Locator } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { Effect } from 'effect';

import { DraftCardSchema } from '#src/features/drafts/model/draft-card.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import { ATTACHED_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { widgetSceneShowing } from '#tests/helpers/widget-scenes.ts';

/**
 * A draft with a scene and a person whose thumbnails could not be prepared, so its card carries none.
 */
const UNPREVIEWED_DRAFT_CARD = DraftCardSchema.make({
  ...ATTACHED_DRAFT_CARD,
  thumbnails: [],
});

layer(McpAppsBridge.layerTest)('Draft card without thumbnails scene', (it) => {
  it.effect('says the attached images have no preview instead of drawing them', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(UNPREVIEWED_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      scene
        .expect(Locator.tag('img'))
        .toBeAbsent()
        .expect(
          Locator.text('Preview unavailable', {
            exact: true,
          }),
        )
        .toHaveCount(2);
    });
  });
});
