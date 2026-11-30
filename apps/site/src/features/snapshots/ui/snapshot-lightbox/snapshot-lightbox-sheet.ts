import type { Html } from '@effect/ui/html';
import { InfoIcon } from '@studio/icons/shared/ui/info.ts';
import { Sheet, SheetPanel } from '@studio/ui/shared/ui/sheet/sheet.ts';

import { SnapshotLightboxMessage } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightboxPanel, type SnapshotLightboxPanelProps } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-panel.ts';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Props of {@link SnapshotLightboxSheet}: what the panel shows, and whether the sheet is open.
 */
export interface SnapshotLightboxSheetProps extends SnapshotLightboxPanelProps {
  readonly isOpen: boolean;
}

/**
 * Options of {@link SnapshotLightboxSheet}: its `props`.
 */
export interface SnapshotLightboxSheetOptions {
  readonly props: SnapshotLightboxSheetProps;
}

/**
 * The details panel as a sheet: docked beside the photograph on a wide screen and a drawer along the bottom on a phone,
 * with the round trigger that reopens it.
 */
export const SnapshotLightboxSheet = (h: Html.H<typeof SnapshotLightboxMessage.Type>, options: SnapshotLightboxSheetOptions) => {
  const { isOpen, ...panel } = options.props;

  return Sheet(h, {
    onClose: SnapshotLightboxMessage.RequestedClosePanel(),
    onOpen: SnapshotLightboxMessage.OpenedPanel(),
    props: {
      open: isOpen,
    },
    view: (drawer) => {
      return h.div.children(
        drawer.trigger(h.button.attr('aria-label', 'Details').class(styles.details)).children(InfoIcon(h)),
        SheetPanel(h, {
          parts: drawer,
          props: {
            closeLabel: 'Close details',
            label: 'Details',
          },
          view: [
            SnapshotLightboxPanel(h, {
              onCopy: SnapshotLightboxMessage.RequestedCopyId(),
              onReject: SnapshotLightboxMessage.RequestedReject(),
              onToggleFavorite: SnapshotLightboxMessage.RequestedToggleFavorite(),
              props: panel,
            }),
          ],
        }),
      );
    },
  });
};
