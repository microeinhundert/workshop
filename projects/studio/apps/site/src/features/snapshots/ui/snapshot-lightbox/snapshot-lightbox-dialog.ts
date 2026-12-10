import type { AlertDialogParts } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { ViewerDialog } from '@microeinhundert/studio-ui/shared/ui/viewer-dialog/viewer-dialog.ts';
import type { Option } from 'effect';

import { SnapshotLightboxControls } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-controls.ts';
import type { SnapshotLightboxMessage } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightboxSheet, type SnapshotLightboxSheetProps } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-sheet.ts';
import { SnapshotLightboxStage } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-stage.ts';

/**
 * Props of {@link SnapshotLightboxDialog}: what the sheet shows and whether it is open, and whether the gallery has a
 * snapshot before and after the one shown, and where the one shown sits among the gallery's, as the counter reads it.
 */
export interface SnapshotLightboxDialogProps extends SnapshotLightboxSheetProps {
  readonly hasNext: boolean;
  readonly hasPrevious: boolean;
  readonly position: Option.Option<string>;
}

/**
 * Options of {@link SnapshotLightboxDialog}.
 */
export interface SnapshotLightboxDialogOptions {
  /**
   * The dialog's parts.
   */
  readonly parts: AlertDialogParts;
  /**
   * The props of {@link SnapshotLightboxDialog}.
   */
  readonly props: SnapshotLightboxDialogProps;
}

/**
 * The lightbox's dialog while it is shown, named "Snapshot detail": the backdrop and the popup, which takes focus as
 * the dialog opens, with the photograph filling it, the controls over it and the details sheet laid over its right
 * side.
 */
export const SnapshotLightboxDialog = (h: Html.H<typeof SnapshotLightboxMessage.Type>, options: SnapshotLightboxDialogOptions) => {
  const { hasNext, hasPrevious, position, ...sheet } = options.props;

  return ViewerDialog(h, {
    parts: options.parts,
    props: 'Snapshot detail',
    view: [
      SnapshotLightboxStage(h, {
        props: {
          card: sheet.card,
          position,
          result: sheet.result,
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
        props: sheet,
      }),
    ],
  });
};
