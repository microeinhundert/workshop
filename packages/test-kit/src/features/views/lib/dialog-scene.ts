import type { View } from '@effect/ui';
import { type AlertDialogParts, Dialog } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { HtmlScene } from '@effect/ui/html/testing';
import { Effect, Function, Schema } from 'effect';

import { startedDialog } from '#src/features/views/lib/kit-dialogs.ts';

/**
 * A view drawn on the parts of an open dialog of Effect UI kit, such as a modal's head: its title, its close button.
 */
export type DialogView = (h: Html.H<never>, dialog: AlertDialogParts) => View.Content<never>;

/**
 * A component that holds nothing and draws one view on the parts of a dialog that is open from the start.
 */
const dialogHost = (view: DialogView) => {
  return Html.component({
    message: Schema.Never,
    model: Schema.Struct({}),
    name: 'DialogHost',
  }).make({
    init: Function.constant({}),
    update: ($) => {
      return $.model;
    },
    view: (h) => {
      return Dialog(h, {
        props: {
          open: true,
        },
        view: (dialog) => {
          return view(h, dialog);
        },
      });
    },
  });
};

/**
 * Draws a view on the parts of an open dialog in a Scene, without a browser, and succeeds with the Scene once the kit's
 * dialog has left its starting style (`startedDialog`), so the view's parts are drawn as the person sees them. The
 * browser tests of a modal are the only other way to see a modal's parts drawn.
 */
export const dialogScene = Effect.fn('dialogScene')(function* (view: DialogView) {
  const scene = yield* HtmlScene.make(dialogHost(view), {});
  const started = yield* startedDialog;

  return scene.givenChild(Dialog, started);
});
