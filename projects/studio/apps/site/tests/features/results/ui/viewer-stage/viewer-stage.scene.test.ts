// @vitest-environment happy-dom

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { TrackZoomGestures } from '@microeinhundert/studio-ui/shared/ui/pan-zoom/zoom-gestures.ts';
import { Slides } from '@microeinhundert/studio-ui/shared/ui/snap-strip/follow-slides.ts';
import { Array, Effect } from 'effect';

import { IMAGES, LOADED, StageHost } from '#tests/helpers/viewer-stage-fixtures.ts';

/**
 * The arrow named `name`, a link.
 */
const arrow = (name: string) => {
  return HtmlLocator.role('link', {
    name,
  });
};

/**
 * Acknowledges the zoom of every slide of the stage's scene, which follows only the slide at `shown` on screen.
 */
const zoomsAt = (scene: HtmlScene.Steps<typeof StageHost>, shown: number) => {
  return Array.reduce(IMAGES, scene, (acknowledged, _image, index) => {
    return acknowledged.expectMount(
      TrackZoomGestures({
        isShown: index === shown,
      }),
    );
  });
};

/**
 * The slot that names the image on screen.
 */
const ACTIONS = Locator.attr('id', 'actions');

describe('Viewer stage scene', () => {
  it.effect('opens its strip at the image shown and follows the image it is moved to, with its arrows and actions', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(StageHost, LOADED);

      zoomsAt(
        scene.expectMount(
          Slides.FollowSlides({
            start: 1,
          }),
        ),
        1,
      )
        .expect(ACTIONS)
        .toHaveText(`Actions of ${IMAGES[1]?.label}`)
        .expect(arrow('Next image'))
        .toBeAbsent()
        .expect(arrow('Previous image'))
        .toHaveAttribute('href', '#slide-draft-first')
        .mounted(Slides.FollowSlides, 0);

      zoomsAt(scene, 0).expect(ACTIONS).toHaveText(`Actions of ${IMAGES[0]?.label}`).expect(arrow('Previous image')).toBeAbsent().expect(arrow('Next image')).toHaveAttribute('href', '#slide-draft-second');
    });
  });
});
