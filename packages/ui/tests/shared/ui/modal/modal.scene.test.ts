// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Dialog, DialogEvents, Drawer, DrawerEvents } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect, Function, Schema } from 'effect';

import { Modal } from '#src/shared/ui/modal/modal.ts';
import { Sheet } from '#src/shared/ui/sheet/sheet.ts';

/**
 * What the viewer under test hears: which of its two dialogs was asked to close.
 */
const ViewerMessage = UiSchema.TaggedEnum({
  RequestedCloseDetails: {},
  RequestedCloseSettings: {},
});

/**
 * A viewer that draws a modal and a sheet, both closed, each under its own key.
 */
const Viewer = Html.component({
  message: ViewerMessage,
  model: Schema.Boolean,
  name: 'Viewer',
}).make({
  init: Function.constFalse,
  update: {
    RequestedCloseDetails: ($) => {
      return $.set(true);
    },
    RequestedCloseSettings: ($) => {
      return $.set(false);
    },
  },
  view: (h) => {
    return h.main.children(
      Modal(h, {
        key: 'settings',
        onClose: ViewerMessage.RequestedCloseSettings(),
        props: {
          open: false,
        },
        view: () => {
          return h.div;
        },
      }),
      Sheet(h, {
        key: 'details',
        onClose: ViewerMessage.RequestedCloseDetails(),
        props: {
          open: false,
        },
        view: () => {
          return h.div;
        },
      }),
    );
  },
});

describe('Keyed dialogs', () => {
  it.effect('lets a scene send the close of the modal under its key', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Viewer, {});

      scene.childEmit(
        Dialog,
        'settings',
        DialogEvents.RequestedClose({
          reason: 'escape-key',
        }),
      );
    });
  });

  it.effect('lets a scene send the close of the sheet under its key', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Viewer, {});

      scene.childEmit(
        Drawer,
        'details',
        DrawerEvents.RequestedClose({
          reason: 'escape-key',
        }),
      );
    });
  });
});
