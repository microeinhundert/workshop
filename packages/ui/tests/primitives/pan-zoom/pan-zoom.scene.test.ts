// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect, Function, Schema } from 'effect';

import { PanZoom } from '#src/primitives/pan-zoom/pan-zoom.ts';
import { TrackZoomGestures } from '#src/primitives/pan-zoom/zoom-gestures.ts';

/**
 * What the gallery under test hears: a press of its button that takes the picture off screen.
 */
const GalleryMessage = UiSchema.TaggedEnum({
  ClickedAway: {},
});

/**
 * A gallery whose one picture zooms and pans in its frame until its button takes it off screen.
 */
const Gallery = Html.component({
  message: GalleryMessage,
  model: Schema.Boolean,
  name: 'Gallery',
}).make({
  init: Function.constTrue,
  update: {
    ClickedAway: ($) => {
      return $.set(false);
    },
  },
  view: (h, isShown) => {
    return h.main.children(
      h.div.children(
        PanZoom(h, {
          props: {
            isShown,
            label: 'Zoomable picture',
          },
          view: h.img.attrs({
            alt: 'A lighthouse',
            src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
          }),
        }).attr('id', 'frame'),
      ),
      h.button.attr('id', 'away').on('click', GalleryMessage.ClickedAway()).children('Away'),
    );
  },
});

describe('PanZoom scene', () => {
  it.effect('names the frame as a group, makes it focusable, announces its keys and follows whether it is on screen', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Gallery, {});

      scene
        .expectMount(
          TrackZoomGestures({
            isShown: true,
          }),
        )
        .expect(
          HtmlLocator.role('group', {
            name: 'Zoomable picture',
          }),
        )
        .toHaveAttribute('tabindex', '0')
        .expect(
          HtmlLocator.role('group', {
            name: 'Zoomable picture',
          }),
        )
        .toHaveAttribute('aria-keyshortcuts', '+ - 0')
        .click(
          HtmlLocator.role('button', {
            name: 'Away',
          }),
        )
        .expectMount(
          TrackZoomGestures({
            isShown: false,
          }),
        );
    });
  });
});
