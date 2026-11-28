// @vitest-environment happy-dom
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { Slides } from '#src/primitives/snap-strip/follow-slides.ts';
import { Album } from '#tests/helpers/snap-strip-fixtures.ts';

/**
 * The arrow named `name`, a link.
 */
const arrow = (name: string) => {
  return HtmlLocator.role('link', {
    name,
  });
};

describe('SnapStrip scene', () => {
  it.effect('opens the strip at its start and moves the arrows with each slide it reports', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Album, {});

      scene
        .expectMount(
          Slides.FollowSlides({
            start: 1,
          }),
        )
        .expect(arrow('Previous season'))
        .toHaveAttribute('href', '#spring')
        .expect(arrow('Next season'))
        .toHaveAttribute('href', '#autumn')
        .mounted(Slides.FollowSlides, 2)
        .expect(arrow('Next season'))
        .toBeAbsent()
        .expect(arrow('Previous season'))
        .toHaveAttribute('href', '#summer')
        .mounted(Slides.FollowSlides, 0)
        .expect(arrow('Previous season'))
        .toBeAbsent()
        .expect(arrow('Next season'))
        .toHaveAttribute('href', '#summer');
    });
  });
});
