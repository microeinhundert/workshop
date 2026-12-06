import type { Html } from '@effect/ui/html';
import { EyeOffIcon } from '@microeinhundert/studio-icons/shared/ui/eye-off.ts';
import { InfoIcon } from '@microeinhundert/studio-icons/shared/ui/info.ts';
import { StarIcon } from '@microeinhundert/studio-icons/shared/ui/star.ts';
import { ActionPill, ActionPillButton } from '@microeinhundert/studio-ui/shared/ui/action-pill/action-pill.ts';
import type { SheetParts } from '@microeinhundert/studio-ui/shared/ui/sheet/sheet.ts';

import { FAVORITE_LABEL } from '#src/features/generations/model/favorite-display.ts';
import { SnapshotLightboxMessage } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';

/**
 * Options of {@link SnapshotLightboxBar}.
 */
export interface SnapshotLightboxBarOptions {
  /**
   * The parts of the details sheet, whose trigger the bar holds.
   */
  readonly parts: SheetParts;
  /**
   * Whether the snapshot is a favorite.
   */
  readonly props: {
    readonly isFavorite: boolean;
  };
}

/**
 * Options of {@link SnapshotLightboxBarFavorite}.
 */
interface SnapshotLightboxBarFavoriteOptions {
  /**
   * Whether the snapshot is a favorite.
   */
  readonly props: SnapshotLightboxBarOptions['props'];
}

/**
 * The Favorite button, pressed (its star filled) while the snapshot is one, which the F key presses too.
 */
const SnapshotLightboxBarFavorite = (h: Html.H<typeof SnapshotLightboxMessage.Type>, options: SnapshotLightboxBarFavoriteOptions) => {
  return ActionPillButton(h, {
    props: {
      label: FAVORITE_LABEL,
    },
  })
    .attrs({
      'aria-keyshortcuts': 'F',
      'aria-pressed': String(options.props.isFavorite),
    })
    .on('click', SnapshotLightboxMessage.RequestedToggleFavorite())
    .children(StarIcon(h));
};

/**
 * The Reject button, which the R key presses too.
 */
const SnapshotLightboxBarReject = (h: Html.H<typeof SnapshotLightboxMessage.Type>) => {
  return ActionPillButton(h, {
    props: {
      label: 'Reject',
    },
  })
    .attr('aria-keyshortcuts', 'R')
    .on('click', SnapshotLightboxMessage.RequestedReject())
    .children(EyeOffIcon(h));
};

/**
 * The glass action pill along the bottom of the photograph, as the generation viewer has it: Favorite, Details, the
 * trigger of the details sheet, which looks pressed while the sheet is open, and Reject.
 */
export const SnapshotLightboxBar = (h: Html.H<typeof SnapshotLightboxMessage.Type>, options: SnapshotLightboxBarOptions) => {
  return ActionPill(h, {
    view: [
      SnapshotLightboxBarFavorite(h, options),
      options.parts
        .trigger(
          ActionPillButton(h, {
            props: {
              label: 'Details',
            },
          }),
        )
        .children(InfoIcon(h)),
      SnapshotLightboxBarReject(h),
    ],
  });
};
