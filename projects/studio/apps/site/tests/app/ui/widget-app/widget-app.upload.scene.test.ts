// @vitest-environment happy-dom

import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';
import { ASKING_DRAFT_CARD, ATTACHED_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { widgetSceneShowing } from '#tests/helpers/widget-scenes.ts';

/**
 * The file input of the card's upload control.
 */
const FILE_INPUT = Locator.attr('type', 'file');

/**
 * What the card says when the host offers no file upload.
 */
const CANNOT_UPLOAD = Locator.text('This ChatGPT app cannot upload files, so the photo cannot be added from this card.');

describe('Widget app scenes, photo upload', () => {
  it.effect('labels the upload control of a draft that asks for its scene photo, with an enabled file input', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(ASKING_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      scene.expect(Locator.text('Upload your scene photo')).toExist().expect(FILE_INPUT).toExist().expect(FILE_INPUT).toBeDisabled(false).expect(CANNOT_UPLOAD).toBeAbsent();
    });
  });

  it.effect('says the photo cannot be added from the card, and offers no file input, when the host cannot upload', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(ASKING_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result, STUDIO_ORIGIN, false);

      scene.expect(CANNOT_UPLOAD).toExist().expect(FILE_INPUT).toBeAbsent().expect(Locator.text('Upload your scene photo')).toBeAbsent();
    });
  });

  it.effect('offers no upload control for a draft that asks for no photo', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(ATTACHED_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      scene.expect(FILE_INPUT).toBeAbsent().expect(CANNOT_UPLOAD).toBeAbsent();
    });
  });
});
