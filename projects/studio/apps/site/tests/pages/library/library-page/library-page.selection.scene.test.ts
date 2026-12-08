// @vitest-environment happy-dom

import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Cause, Effect } from 'effect';

import { LibrarySelection } from '#src/features/results/ui/library-selection/library-selection.ts';
import { libraryScene } from '#tests/helpers/library-page-scenes.ts';

/**
 * The Select button while the page does not select images.
 */
const NOT_SELECTING = Locator.attr('aria-pressed', 'false');

/**
 * The Select button while the page selects images.
 */
const SELECTING = Locator.attr('aria-pressed', 'true');

describe('Library page selection scene', () => {
  it.effect('ends selecting when its selection bar fails', () => {
    return Effect.gen(function* () {
      const scene = yield* libraryScene();

      scene.keepPending('images').click(NOT_SELECTING).expect(SELECTING).toExist().childFailure(LibrarySelection, Cause.die('the selection bar failed')).expect(NOT_SELECTING).toExist().expect(SELECTING).toBeAbsent();
    });
  });
});
