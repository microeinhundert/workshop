import { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { type ModalParts, ModalPopup } from '@studio/ui/shared/ui/modal/modal.ts';
import { Option } from 'effect';

import { SnapshotLightboxControls } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-controls.ts';
import type { SnapshotLightboxMessage } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightboxSheet, type SnapshotLightboxSheetProps } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-sheet.ts';
import { SnapshotLightboxStage } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-stage.ts';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Props of {@link SnapshotLightboxDialog}: what the sheet shows and whether it is open, and whether the gallery has a
 * snapshot before and after the one shown.
 */
export interface SnapshotLightboxDialogProps extends SnapshotLightboxSheetProps {
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
}

/**
 * Options of {@link SnapshotLightboxDialog}: the dialog's parts and its `props`.
 */
export interface SnapshotLightboxDialogOptions {
  readonly parts: ModalParts;
  readonly props: SnapshotLightboxDialogProps;
}

/**
 * The popup's content: the photograph, the controls over it and the details sheet.
 */
const SnapshotLightboxDialogContent = (h: Html.H<typeof SnapshotLightboxMessage.Type>, options: SnapshotLightboxDialogOptions) => {
  const { assessment, card, favorite, hasNext, hasPrevious, id, isOpen, licenceMode, result } = options.props;

  return [
    SnapshotLightboxStage(h, {
      props: {
        card,
        isDocked: isOpen,
        result,
      },
    }),
    SnapshotLightboxControls(h, {
      parts: options.parts,
      props: {
        hasNext,
        hasPrevious,
      },
    }),
    SnapshotLightboxSheet(h, {
      props: {
        assessment,
        card,
        favorite,
        id,
        isOpen,
        licenceMode,
        result,
      },
    }),
  ];
};

/**
 * The lightbox's dialog while it is shown: the backdrop and the popup, which takes focus as the dialog opens, with the
 * photograph, the controls and the details sheet.
 */
export const SnapshotLightboxDialog = (h: Html.H<typeof SnapshotLightboxMessage.Type>, options: SnapshotLightboxDialogOptions) => {
  const { parts } = options;

  return Option.match(Option.fromUndefinedOr(parts.portal(h.dialog.attr('aria-label', 'Snapshot detail'))), {
    onNone: () => {
      return View.text('');
    },
    onSome: (portal) => {
      return portal.children(
        parts.backdrop(h.div.class(styles.backdrop)),
        parts
          .initialFocus(
            ModalPopup(h, {
              parts,
            }).class(styles.popup),
          )
          .children(...SnapshotLightboxDialogContent(h, options)),
      );
    },
  });
};
