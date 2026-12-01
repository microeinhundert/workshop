import type { AlertDialogParts } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { ChevronLeftIcon } from '@studio/icons/shared/ui/chevron-left.ts';
import { ChevronRightIcon } from '@studio/icons/shared/ui/chevron-right.ts';
import { IconButton } from '@studio/ui/shared/ui/icon-button/icon-button.ts';

import { SnapshotLightboxMessage } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Options of {@link SnapshotLightboxControls}: the dialog's parts, and whether the gallery has a snapshot before and
 * after the one shown and whether the details sheet lies over the photograph's right side, which moves the next arrow clear of it, as its `props`.
 */
export interface SnapshotLightboxControlsOptions {
  readonly parts: AlertDialogParts;
  readonly props: {
    readonly hasNext: boolean;
    readonly hasPrevious: boolean;
    readonly isDocked: boolean;
  };
}

/**
 * The button that leaves the lightbox, as the dialog's close part.
 */
const SnapshotLightboxControlsClose = (h: Html.H<typeof SnapshotLightboxMessage.Type>, options: SnapshotLightboxControlsOptions) => {
  return options.parts
    .close(
      IconButton(h, {
        props: {
          label: 'Close snapshot',
          type: 'button',
        },
      }),
    )
    .attr('id', 'snapshot-lightbox-close')
    .children(ChevronLeftIcon(h));
};

/**
 * The arrow to the previous snapshot, off where the gallery has none.
 */
const SnapshotLightboxControlsPrevious = (h: Html.H<typeof SnapshotLightboxMessage.Type>, options: SnapshotLightboxControlsOptions) => {
  return IconButton(h, {
    onPress: SnapshotLightboxMessage.RequestedPrevious(),
    props: {
      disabled: !options.props.hasPrevious,
      label: 'Previous snapshot',
      size: 'large',
      type: 'button',
    },
  })
    .class(styles.previous)
    .children(ChevronLeftIcon(h));
};

/**
 * The arrow to the next snapshot, off where the gallery has none.
 */
const SnapshotLightboxControlsNext = (h: Html.H<typeof SnapshotLightboxMessage.Type>, options: SnapshotLightboxControlsOptions) => {
  return IconButton(h, {
    onPress: SnapshotLightboxMessage.RequestedNext(),
    props: {
      disabled: !options.props.hasNext,
      label: 'Next snapshot',
      size: 'large',
      type: 'button',
    },
  })
    .class(styles.next)
    .children(ChevronRightIcon(h));
};

/**
 * The controls over the photograph: the back button that leaves the lightbox and the arrows to the previous and the next
 * snapshot.
 */
export const SnapshotLightboxControls = (h: Html.H<typeof SnapshotLightboxMessage.Type>, options: SnapshotLightboxControlsOptions) => {
  return h.div.class(styles.controls, options.props.isDocked && styles.docked).children(SnapshotLightboxControlsClose(h, options), SnapshotLightboxControlsPrevious(h, options), SnapshotLightboxControlsNext(h, options));
};
