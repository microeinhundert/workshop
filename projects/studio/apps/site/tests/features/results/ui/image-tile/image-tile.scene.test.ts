// @vitest-environment happy-dom

import { HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Motion } from '@microeinhundert/studio-ui/shared/ui/motion/motion.ts';
import { Effect } from 'effect';

import { TileHost } from '#tests/helpers/image-tile-fixtures.ts';

describe('Image tile scene', () => {
  it.effect('enters as asked and glides by its place in the grid', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(TileHost, {
        enter: 'rise',
        image: 'ready',
      });

      scene.expectMount(
        Motion.Animate({
          enter: 'rise',
          isLeaving: false,
          layout: '0',
        }),
      );
    });
  });
});
