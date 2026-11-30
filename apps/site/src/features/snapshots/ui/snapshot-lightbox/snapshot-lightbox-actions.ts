import type { Html } from '@effect/ui/html';
import { EyeOffIcon } from '@studio/icons/shared/ui/eye-off.ts';
import { StarIcon } from '@studio/icons/shared/ui/star.ts';
import { Chip } from '@studio/ui/shared/ui/chip/chip.ts';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Options of {@link SnapshotLightboxActions}: the messages the chips that favorite the snapshot (`onToggleFavorite`) and
 * reject it (`onReject`) send, and whether the snapshot is a favorite, as its `props`.
 */
export interface SnapshotLightboxActionsOptions<Msg> {
  readonly onReject: Msg;
  readonly onToggleFavorite: Msg;
  readonly props: {
    readonly isFavorite: boolean;
  };
}

/**
 * The chips that favorite the snapshot, pressed (filled with the accent, its star filled) while it is one, and reject it,
 * which the keys F and R press too: the person's quick verdicts, secondary to the download.
 */
export const SnapshotLightboxActions = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxActionsOptions<Msg>) => {
  return h.div.class(styles.chips).children(
    Chip(h, {
      leading: [StarIcon(h)],
      props: {
        label: 'Favorite',
        removable: false,
      },
    })
      .attrs({
        'aria-keyshortcuts': 'F',
        'aria-pressed': String(options.props.isFavorite),
      })
      .class(styles.favorite)
      .on('click', options.onToggleFavorite),
    Chip(h, {
      leading: [EyeOffIcon(h)],
      props: {
        label: 'Reject',
        removable: false,
      },
    })
      .attr('aria-keyshortcuts', 'R')
      .on('click', options.onReject),
  );
};
