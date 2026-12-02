// @vitest-environment happy-dom

import { HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { TrackZoomGestures } from '@microeinhundert/studio-ui/shared/ui/pan-zoom/zoom-gestures.ts';
import { Effect } from 'effect';

import { SlideHost } from '#tests/helpers/viewer-slide-fixtures.ts';

describe('Viewer slide scene', () => {
  it.effect('zooms and pans its picture while it is on screen and draws it as it is again once it leaves', () => {
    return Effect.gen(function* () {
      const shown = yield* HtmlScene.make(SlideHost, {
        image: 'ready',
        isPlaceholder: false,
        isShown: true,
      });

      const away = yield* HtmlScene.make(SlideHost, {
        image: 'ready',
        isPlaceholder: false,
        isShown: false,
      });

      shown.expectMount(
        TrackZoomGestures({
          isShown: true,
        }),
      );
      away.expectMount(
        TrackZoomGestures({
          isShown: false,
        }),
      );
    });
  });
});
