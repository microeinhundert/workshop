import type { Html } from '@effect/ui/html';
import { InfoIcon } from '@studio/icons/shared/ui/info.ts';
import { Sheet, SheetPanel } from '@studio/ui/shared/ui/sheet/sheet.ts';

import { LIGHTBOX_SHEET_KEY, SnapshotLightboxMessage } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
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
 * Options of {@link SnapshotLightboxSheetPanel}: what the panel shows, as its `props`.
 */
interface SnapshotLightboxSheetPanelOptions {
  readonly props: SnapshotLightboxPanelProps;
}

/**
 * The details panel of the sheet, whose buttons and assessment ask the lightbox to copy the snapshot's ID, to reject it,
 * to favorite it, to put it in a collection or take it out and to save the rating and notes.
 */
const SnapshotLightboxSheetPanel = (h: Html.H<typeof SnapshotLightboxMessage.Type>, options: SnapshotLightboxSheetPanelOptions) => {
  return SnapshotLightboxPanel(h, {
    onCopy: SnapshotLightboxMessage.RequestedCopyId(),
    onReject: SnapshotLightboxMessage.RequestedReject(),
    onSaveAssessment: (draft) => {
      return SnapshotLightboxMessage.RequestedSaveAssessment(draft);
    },
    onToggleCollection: (collectionId) => {
      return SnapshotLightboxMessage.RequestedToggleCollection({
        collectionId,
      });
    },
    onToggleFavorite: SnapshotLightboxMessage.RequestedToggleFavorite(),
    props: options.props,
  });
};

/**
 * The details panel as a sheet: docked beside the photograph on a wide screen and a drawer along the bottom on a phone,
 * with the round trigger that reopens it. Escape closes the lightbox, not only the sheet, so one press leaves it.
 */
export const SnapshotLightboxSheet = (h: Html.H<typeof SnapshotLightboxMessage.Type>, options: SnapshotLightboxSheetOptions) => {
  const { isOpen, ...panel } = options.props;

  return Sheet(h, {
    key: LIGHTBOX_SHEET_KEY,
    onClose: SnapshotLightboxMessage.RequestedClosePanel(),
    onEscape: SnapshotLightboxMessage.RequestedCloseSnapshot(),
    onOpen: SnapshotLightboxMessage.RequestedOpenPanel(),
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
            SnapshotLightboxSheetPanel(h, {
              props: panel,
            }),
          ],
        }),
      );
    },
  });
};
