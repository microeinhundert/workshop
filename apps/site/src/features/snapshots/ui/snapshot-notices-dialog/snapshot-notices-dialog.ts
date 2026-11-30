import type { AlertDialogParts } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { AlertIcon } from '@studio/icons/shared/ui/alert.ts';
import { CloseIcon } from '@studio/icons/shared/ui/close.ts';
import { IconButton } from '@studio/ui/shared/ui/icon-button/icon-button.ts';
import { Modal, ModalIdSchema, ModalPanel } from '@studio/ui/shared/ui/modal/modal.ts';
import { Array, Number, Option, pipe } from 'effect';

import { noticeCountOf, SnapshotSearchNoticesSchema } from '#src/features/snapshots/model/snapshot-search-notices.ts';
import { SnapshotNoticesDialogMessage, SnapshotNoticesDialogModel } from '#src/features/snapshots/ui/snapshot-notices-dialog/snapshot-notices-dialog-messages.ts';
import { SnapshotNoticesDialogNotices } from '#src/features/snapshots/ui/snapshot-notices-dialog/snapshot-notices-dialog-notices.ts';

import styles from '#src/features/snapshots/ui/snapshot-notices-dialog/snapshot-notices-dialog.module.css';

/**
 * The id of the dialog, which a page's selectors name.
 */
const DIALOG_ID = ModalIdSchema.make('snapshot-notices-dialog');

/**
 * Options of {@link SnapshotNoticesDialogPanel}: the parts of the kit's `Dialog` it draws with, and the dialog's props
 * as its `props`.
 */
interface SnapshotNoticesDialogPanelOptions {
  readonly parts: AlertDialogParts;
  readonly props: typeof SnapshotSearchNoticesSchema.Type;
}

/**
 * The panel's head: the title that names the dialog and the button that closes it.
 */
const SnapshotNoticesDialogHead = (h: Html.H<typeof SnapshotNoticesDialogMessage.Type>, options: SnapshotNoticesDialogPanelOptions) => {
  return h.div.class(styles.head).children(
    options.parts.title(h.h2.class(styles.title)).children('About this search'),
    options.parts
      .close(
        IconButton(h, {
          props: {
            label: 'Close search notices',
            type: 'button',
          },
        }),
      )
      .children(CloseIcon(h)),
  );
};

/**
 * The panel of the dialog: its head, the providers that could not answer, and what else the search says about itself.
 */
const SnapshotNoticesDialogPanel = (h: Html.H<typeof SnapshotNoticesDialogMessage.Type>, options: SnapshotNoticesDialogPanelOptions) => {
  return ModalPanel(h, {
    parts: options.parts,
    view: [
      SnapshotNoticesDialogHead(h, options),
      h.div.class(styles.groups).children(
        ...SnapshotNoticesDialogNotices(h, {
          props: {
            label: 'Providers that could not answer',
            notices: options.props.issues,
          },
        }),
        ...SnapshotNoticesDialogNotices(h, {
          props: {
            label: 'Notes on this search',
            notices: options.props.about,
          },
        }),
      ),
    ],
  });
};

/**
 * Options of {@link SnapshotNoticesDialogOpen}: the parts of the kit's `Dialog` it draws with, and the dialog's props
 * as its `props`.
 */
interface SnapshotNoticesDialogOpenOptions {
  readonly parts: AlertDialogParts;
  readonly props: typeof SnapshotSearchNoticesSchema.Type;
}

/**
 * The orange warning button, named "Search notices (2)" with how many notices there are, as the dialog's `trigger`
 * part; nothing while the search has none.
 */
const SnapshotNoticesDialogOpen = (h: Html.H<typeof SnapshotNoticesDialogMessage.Type>, options: SnapshotNoticesDialogOpenOptions) => {
  return pipe(
    noticeCountOf(options.props),
    Option.liftPredicate(Number.isGreaterThan(0)),
    Option.toArray,
    Array.map((count) => {
      return options.parts
        .trigger(
          IconButton(h, {
            props: {
              label: `Search notices (${count})`,
              tone: 'warning',
              type: 'button',
            },
          }),
        )
        .id('open-snapshot-notices')
        .children(AlertIcon(h));
    }),
  );
};

/**
 * The search notices dialog of the Snapshot Finder (`#snapshot-notices-dialog`): an orange warning button in the page's
 * header, there while the search has anything to say about itself, opens a modal dialog "About this search" that lists
 * the providers that could not answer and the notes about the search, each a quiet row. Escape and the close button
 * close it, and focus goes back to the button (the dialog's trigger part). With no notices it ignores a request to open; its caller draws it only while there are notices (`SnapshotsPageNotices`), so notices that run out while it is open take it away and it starts closed when they return. A restored page shows the dialog closed.
 */
export const SnapshotNoticesDialog = Html.component({
  message: SnapshotNoticesDialogMessage,
  model: SnapshotNoticesDialogModel,
  name: 'SnapshotNoticesDialog',
  props: SnapshotSearchNoticesSchema,
  restore: () => {
    return {
      isOpen: false,
    };
  },
}).make({
  init: () => {
    return {
      isOpen: false,
    };
  },
  update: {
    RequestedCloseNotices: ($) => {
      return $.evolve({
        isOpen: false,
      });
    },
    RequestedOpenNotices: ($) => {
      if (noticeCountOf($.props) === 0) {
        return $.model;
      }

      return $.evolve({
        isOpen: true,
      });
    },
  },
  view: (h, model) => {
    return h.div.class(styles.root).children(
      Modal(h, {
        onClose: SnapshotNoticesDialogMessage.RequestedCloseNotices(),
        onOpen: SnapshotNoticesDialogMessage.RequestedOpenNotices(),
        props: {
          id: DIALOG_ID,
          open: model.isOpen,
        },
        view: (dialog) => {
          return h.div.children(
            ...SnapshotNoticesDialogOpen(h, {
              parts: dialog,
              props: h.props,
            }),
            SnapshotNoticesDialogPanel(h, {
              parts: dialog,
              props: h.props,
            }),
          );
        },
      }),
    );
  },
});
