import type { Html } from '@effect/ui/html';
import { Sheet, SheetPanel, type SheetParts } from '@microeinhundert/studio-ui/shared/ui/sheet/sheet.ts';
import { Option } from 'effect';

import { SnapshotLightboxBar } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-bar.ts';
import { LIGHTBOX_SHEET_KEY, SnapshotLightboxMessage } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightboxPanel, type SnapshotLightboxPanelProps } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-panel.ts';

/**
 * Props of {@link SnapshotLightboxSheet}: what the panel shows, and whether the sheet is open.
 */
export interface SnapshotLightboxSheetProps extends SnapshotLightboxPanelProps {
  readonly isOpen: boolean;
}

/**
 * Options of {@link SnapshotLightboxSheet}.
 */
export interface SnapshotLightboxSheetOptions {
  /**
   * The props of {@link SnapshotLightboxSheet}.
   */
  readonly props: SnapshotLightboxSheetProps;
}

/**
 * Options of {@link SnapshotLightboxSheetPanel}.
 */
interface SnapshotLightboxSheetPanelOptions {
  /**
   * What the panel shows.
   */
  readonly props: SnapshotLightboxPanelProps;
}

/**
 * The details panel of the sheet, whose button and assessment ask the lightbox to copy the snapshot's ID, to put it in
 * a collection or take it out and to save the rating and notes.
 */
const SnapshotLightboxSheetPanel = (h: Html.H<typeof SnapshotLightboxMessage.Type>, options: SnapshotLightboxSheetPanelOptions) => {
  return SnapshotLightboxPanel(h, {
    onCopy: SnapshotLightboxMessage.RequestedCopyId(),
    onSaveAssessment: (draft) => {
      return SnapshotLightboxMessage.RequestedSaveAssessment(draft);
    },
    onToggleCollection: (collectionId) => {
      return SnapshotLightboxMessage.RequestedToggleCollection({
        collectionId,
      });
    },
    props: options.props,
  });
};

/**
 * Options of {@link SnapshotLightboxSheetContent}.
 */
interface SnapshotLightboxSheetContentOptions {
  /**
   * The sheet's parts.
   */
  readonly parts: SheetParts;
  /**
   * What the panel shows.
   */
  readonly props: SnapshotLightboxPanelProps;
}

/**
 * What the sheet draws: the action pill, which holds its trigger, and the sheet's panel.
 */
const SnapshotLightboxSheetContent = (h: Html.H<typeof SnapshotLightboxMessage.Type>, options: SnapshotLightboxSheetContentOptions) => {
  const { parts, props } = options;

  return h.div.children(
    SnapshotLightboxBar(h, {
      parts,
      props: {
        isFavorite: Option.isSome(props.favorite),
      },
    }),
    SheetPanel(h, {
      parts,
      props: {
        closeLabel: 'Close details',
        label: 'Details',
      },
      view: [
        SnapshotLightboxSheetPanel(h, {
          props,
        }),
      ],
    }),
  );
};

/**
 * The details panel as a sheet laid over the photograph: at the right on a wide screen and a drawer along the bottom on
 * a phone, opened by the Details button of the action pill below it. Escape closes the lightbox, not only the sheet, so
 * one press leaves it.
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
      return SnapshotLightboxSheetContent(h, {
        parts: drawer,
        props: panel,
      });
    },
  });
};
