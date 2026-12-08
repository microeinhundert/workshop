// @vitest-environment happy-dom

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { InertPage } from '@microeinhundert/studio-ui/shared/ui/modal/inert-page.ts';
import { Effect } from 'effect';

import { LibrarySelectionEvents } from '#src/features/results/ui/library-selection/library-selection-messages.ts';
import { LibrarySelectionNoDeps } from '#src/features/results/ui/library-selection/library-selection.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

/**
 * The scene of the selection of the given generations.
 */
const selectionOf = (...generations: readonly GenerationRef[]) => {
  return HtmlScene.make(LibrarySelectionNoDeps, {
    generations,
  });
};

/**
 * The page made inert behind the open delete dialog.
 */
const INERT = InertPage({
  open: true,
});

/**
 * What the bar says of the images selected.
 */
const SUMMARY = HtmlLocator.role('status');

/**
 * The delete button of the bar.
 */
const DELETE = Locator.attr('id', 'delete-images');

/**
 * The choice of the dialog that deletes the images.
 */
const CONFIRM = Locator.attr('id', 'confirm-delete-images');

/**
 * The choice of the dialog that keeps the images.
 */
const KEEP = Locator.attr('id', 'keep-images');

describe('Library selection scene', () => {
  it.effect('says how many images are selected and offers to download or delete them', () => {
    return Effect.gen(function* () {
      const scene = yield* selectionOf(generationRef('draft', 'first'), generationRef('draft', 'second'));

      scene.expect(SUMMARY).toHaveText('2 images selected').expect(Locator.attr('aria-disabled', 'true')).toBeAbsent();
    });
  });

  it.effect('disables the actions while no image is selected', () => {
    return Effect.gen(function* () {
      const scene = yield* selectionOf();

      scene.expect(SUMMARY).toHaveText('Select images').expect(Locator.attr('aria-disabled', 'true')).toHaveCount(2);
    });
  });

  it.effect('asks in an alert dialog, naming how many images it deletes, before it deletes them', () => {
    return Effect.gen(function* () {
      const scene = yield* selectionOf(generationRef('draft', 'first'), generationRef('draft', 'second'));

      scene
        .click(DELETE)
        .expectMount(INERT)
        .expect(
          HtmlLocator.role('alertdialog', {
            name: 'Delete these images?',
          }),
        )
        .toExist()
        .expect(Locator.text('This deletes the 2 selected images from your library. This cannot be undone.'))
        .toExist()
        .click(KEEP)
        .expect(CONFIRM)
        .toBeAbsent();
    });
  });

  it.effect('tells its page that selecting is done', () => {
    return Effect.gen(function* () {
      const scene = yield* selectionOf(generationRef('draft', 'first'));

      scene.click(Locator.attr('id', 'done-selecting')).emitted(LibrarySelectionEvents.Ended());
    });
  });
});
