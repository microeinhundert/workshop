import { UiSchema } from '@effect/ui';
import { BrowserHost, Html } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { TrashIcon } from '@studio/icons/views/trash.ts';
import { settled } from '@studio/test-kit/component-views.ts';
import { Effect, Option, Schema } from 'effect';

import { AlertModal } from '#src/primitives/alert-modal/alert-modal.ts';
import { Modal, ModalIdSchema, ModalPanel } from '#src/primitives/modal/modal.ts';

import modalStyles from '#src/primitives/modal/modal.module.css';

/**
 * What the viewer under test hears: the close of its modal and the choices of the alert inside it, none of which
 * changes it.
 */
const ViewerMessage = UiSchema.TaggedEnum({
  Ignored: {},
});

/**
 * An open viewer, a modal whose panel holds an open delete alert, as an image viewer holds its delete dialog.
 */
const Viewer = Html.component({
  message: ViewerMessage,
  model: Schema.Struct({}),
  name: 'Viewer',
}).make({
  init: () => {
    return {};
  },
  update: {
    Ignored: ($) => {
      return $.model;
    },
  },
  view: (h) => {
    return Modal<typeof ViewerMessage.Type, never>(h, {
      onClose: ViewerMessage.Ignored(),
      props: {
        id: ModalIdSchema.make('viewer'),
        open: true,
      },
      view: (dialog) => {
        return ModalPanel<typeof ViewerMessage.Type, never>(h, dialog, [
          AlertModal(h, {
            icon: TrashIcon(h),
            onConfirm: ViewerMessage.Ignored(),
            onKeep: ViewerMessage.Ignored(),
            props: {
              confirmLabel: 'Delete image',
              description: 'The image goes for good.',
              eyebrow: 'MANAGE GENERATION',
              failure: Option.none(),
              id: ModalIdSchema.make('delete-dialog'),
              isBusy: false,
              keepLabel: 'Keep image',
              open: true,
              title: 'Delete this image?',
            },
          }),
        ]);
      },
    });
  },
});

/**
 * The veil of the dialog of the given id, if it draws one.
 */
const veilOf = (id: string) => {
  return Option.fromNullOr(document.querySelector(`#${id} .${modalStyles.backdrop}`));
};

/**
 * Mounts the viewer in the document for as long as the scope lives, and waits until its alert is open.
 */
const openViewer = Effect.gen(function* () {
  const container = yield* Effect.acquireRelease(
    Effect.sync(() => {
      const element = document.createElement('div');

      document.body.append(element);

      return element;
    }),
    (element) => {
      return Effect.sync(() => {
        element.remove();
      });
    },
  );

  yield* BrowserHost.mountEffect(Viewer, {}, container);
  yield* settled(() => {
    return document.querySelector(`#delete-dialog .${modalStyles.popup}:not([data-starting-style])`) !== null;
  });
});

describe('AlertModal inside another dialog', () => {
  it.live('veils the dialog it is drawn in', () => {
    return Effect.gen(function* () {
      yield* openViewer;

      assert.isTrue(Option.isSome(veilOf('delete-dialog')));
    }).pipe(Effect.scoped);
  });
});
