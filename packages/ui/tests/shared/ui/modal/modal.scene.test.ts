// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Dialog, DialogEvents, Drawer, DrawerEvents } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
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
 * A viewer that draws a modal and a sheet, each under its own key, and shows which of them was asked to close.
 */
const Viewer = Html.component({
  message: ViewerMessage,
  model: Schema.Struct({
    isDetailsClosed: Schema.Boolean,
    isSettingsClosed: Schema.Boolean,
  }),
  name: 'Viewer',
}).make({
  init: Function.constant({
    isDetailsClosed: false,
    isSettingsClosed: false,
  }),
  update: {
    RequestedCloseDetails: ($) => {
      return $.evolve({
        isDetailsClosed: true,
      });
    },
    RequestedCloseSettings: ($) => {
      return $.evolve({
        isSettingsClosed: true,
      });
    },
  },
  view: (h, model) => {
    return h.main
      .attr('data-details-closed', String(model.isDetailsClosed))
      .attr('data-settings-closed', String(model.isSettingsClosed))
      .children(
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

      scene.expect(Locator.attr('data-settings-closed', 'true')).toExist().expect(Locator.attr('data-details-closed', 'false')).toExist();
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

      scene.expect(Locator.attr('data-details-closed', 'true')).toExist().expect(Locator.attr('data-settings-closed', 'false')).toExist();
    });
  });
});
