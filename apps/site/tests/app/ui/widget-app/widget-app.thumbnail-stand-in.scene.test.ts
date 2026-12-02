// @vitest-environment happy-dom

import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { DraftCardSchema } from '#src/features/drafts/model/draft-card.ts';
import { ATTACHED_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { widgetSceneShowing } from '#tests/helpers/widget-scenes.ts';

/**
 * A draft with a scene and a person whose thumbnails could not be prepared, so its card carries none.
 */
const UNPREVIEWED_DRAFT_CARD = DraftCardSchema.make({
  ...ATTACHED_DRAFT_CARD,
  thumbnails: [],
});

describe('Draft card without thumbnails scene', () => {
  it.effect('says the attached images have no preview instead of drawing them', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(UNPREVIEWED_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      scene
        .expect(HtmlLocator.role('img'))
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
