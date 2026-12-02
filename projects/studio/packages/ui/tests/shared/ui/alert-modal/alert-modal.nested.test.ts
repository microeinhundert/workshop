import { UiSchema } from '@effect/ui';
import { BrowserHost, Html } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { TrashIcon } from '@microeinhundert/studio-icons/shared/ui/trash.ts';
import { settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { documentContainer } from '@microeinhundert/test-kit/features/views/lib/document-container.ts';
import { Effect, Function, Option, Predicate, Schema } from 'effect';

import { AlertModal } from '#src/shared/ui/alert-modal/alert-modal.ts';
import { Modal, ModalIdSchema, ModalPanel } from '#src/shared/ui/modal/modal.ts';

import modalStyles from '#src/shared/ui/modal/modal.module.css';

/**
 * What the viewer under test hears: the close of its modal and the choices of the alert inside it, none of which
 * changes it.
 */
const ViewerMessage = UiSchema.TaggedEnum({
  ConfirmedDeleteAlert: {},
  KeptDeleteAlert: {},
  RequestedCloseModal: {},
});

/**
 * An open viewer, a modal whose panel holds an open delete alert, as an image viewer holds its delete dialog.
 */
const Viewer = Html.component({
  message: ViewerMessage,
  model: Schema.Struct({}),
  name: 'Viewer',
}).make({
  init: Function.constant({}),
  update: {
    ConfirmedDeleteAlert: ($) => {
      return $.model;
    },
    KeptDeleteAlert: ($) => {
      return $.model;
    },
    RequestedCloseModal: ($) => {
      return $.model;
    },
  },
  view: (h) => {
    return Modal<typeof ViewerMessage.Type, never>(h, {
      onClose: ViewerMessage.RequestedCloseModal(),
      props: {
        id: ModalIdSchema.make('viewer'),
        open: true,
      },
      view: (dialog) => {
        return ModalPanel(h, {
          parts: dialog,
          view: [
            AlertModal(h, {
              icon: TrashIcon(h),
              onConfirm: ViewerMessage.ConfirmedDeleteAlert(),
              onKeep: ViewerMessage.KeptDeleteAlert(),
              props: {
                confirmLabel: 'Delete image',
                description: 'The image goes for good.',
                failure: Option.none(),
                id: ModalIdSchema.make('delete-dialog'),
                isBusy: false,
                keepLabel: 'Keep image',
                open: true,
                title: 'Delete this image?',
              },
            }),
          ],
        });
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
  const container = yield* documentContainer;

  yield* BrowserHost.mountEffect(Viewer, {}, container);
  yield* settled('the delete dialog popup has started', () => {
    return Predicate.isNotNull(document.querySelector(`#delete-dialog .${modalStyles.popup}:not([data-starting-style])`));
  });
});

describe('AlertModal inside another dialog', () => {
  it.live('veils the dialog it is drawn in', () => {
    return Effect.gen(function* () {
      yield* openViewer;

      assert.isTrue(Option.isSome(veilOf('delete-dialog')));
    });
  });
});
