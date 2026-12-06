// @vitest-environment happy-dom

import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { ChooseMode } from '#src/app/ui/widget-app/widget-app.ts';
import { ATTACHED_DRAFT_CARD, MODE_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { SURPRISE_ME_MODE } from '#tests/helpers/generation-modes.ts';
import { widgetSceneShowing } from '#tests/helpers/widget-scenes.ts';

/**
 * The button of a mode.
 */
const SURPRISE_ME = Locator.text('Surprise me');

/**
 * The line the card shows while the chosen mode is saved.
 */
const SAVING = Locator.text('Saving your choice and starting the composition…');

describe('Widget app scenes, generation mode', () => {
  it.effect('offers a button for each mode of a draft card that offers them', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(MODE_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      scene.expect(Locator.tag('button')).toHaveCount(2).expect(SURPRISE_ME).toExist().expect(Locator.text('Walk through')).toExist();
    });
  });

  it.effect('saves the mode of the button that is pressed and disables the buttons and the photo inputs while it saves', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(MODE_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      const choosing = ChooseMode.make({
        draftId: MODE_DRAFT_CARD.id,
        mode: SURPRISE_ME_MODE,
      });

      scene
        .click(SURPRISE_ME)
        .keepPending(choosing)
        .expect(SAVING)
        .toExist()
        .expect(Locator.attr('disabled'))
        .toHaveCount(4)
        .resolve(
          choosing,
          WidgetAppMessage.FailedChooseMode({
            message: 'Try again.',
          }),
        );
    });
  });

  it.effect('offers no mode button for a draft card that offers none', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(ATTACHED_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      scene.expect(Locator.tag('button')).toBeAbsent();
    });
  });
});
