// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Drawer, DrawerEvents } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect, Function, Schema } from 'effect';

import { Sheet } from '#src/shared/ui/sheet/sheet.ts';

/**
 * What the viewer under test hears: its sheet or the viewer around it asked to close.
 */
const ViewerMessage = UiSchema.TaggedEnum({
  RequestedCloseSheet: {},
  RequestedCloseViewer: {},
});

/**
 * A viewer whose sheet answers Escape by closing the viewer, and every other close by closing the sheet; it shows which
 * of them was asked.
 */
const Viewer = Html.component({
  message: ViewerMessage,
  model: Schema.String,
  name: 'Viewer',
}).make({
  init: Function.constant('none'),
  update: {
    RequestedCloseSheet: ($) => {
      return $.set('sheet');
    },
    RequestedCloseViewer: ($) => {
      return $.set('viewer');
    },
  },
  view: (h, asked) => {
    return h.main.children(
      Sheet(h, {
        onClose: ViewerMessage.RequestedCloseSheet(),
        onEscape: ViewerMessage.RequestedCloseViewer(),
        props: {
          open: true,
        },
        view: () => {
          return h.div;
        },
      }),
      h.output.children(asked),
    );
  },
});

describe('Sheet escape scene', () => {
  it.effect('sends the message for Escape when it has one', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Viewer, {});

      scene
        .childEmit(
          Drawer,
          DrawerEvents.RequestedClose({
            reason: 'escape-key',
          }),
        )
        .expect(Locator.tag('output'))
        .toHaveText('viewer');
    });
  });

  it.effect('sends the message for every other close', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Viewer, {});

      scene
        .childEmit(
          Drawer,
          DrawerEvents.RequestedClose({
            reason: 'close-press',
          }),
        )
        .expect(Locator.tag('output'))
        .toHaveText('sheet');
    });
  });
});
