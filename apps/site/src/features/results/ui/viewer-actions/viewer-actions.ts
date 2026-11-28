import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { InfoIcon } from '@studio/icons/views/info.ts';
import { TrashIcon } from '@studio/icons/views/trash.ts';
import { AlertModal, type AlertModalProps } from '@studio/ui/primitives/alert-modal/alert-modal.ts';
import { Sheet, SheetPanel } from '@studio/ui/primitives/sheet/sheet.ts';
import { Option } from 'effect';

import { imageState, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { FavoriteToggleStar } from '#src/features/results/ui/favorite-toggle/favorite-toggle.ts';

import styles from '#src/features/results/ui/viewer-actions/viewer-actions.module.css';
import detailsStyles from '#src/features/results/ui/viewer-details/viewer-details.module.css';

/**
 * What the Details sheet of {@link ViewerActions} draws: whether it is open, the messages that open and close it, and
 * the details it holds.
 */
interface ViewerActionsDetails<Msg, Requirements> {
  readonly content: View.Children<Msg, Requirements>;
  readonly isOpen: boolean;
  readonly onClose: Msg;
  readonly onOpen: Msg;
}

/**
 * What the favorite star of {@link ViewerActions} draws: whether it shows a favorite, the failure of the last save and
 * the message a press sends.
 */
interface ViewerActionsFavorite<Msg> {
  readonly failure: Option.Option<string>;
  readonly isFavorite: boolean;
  readonly onPress: Msg;
}

/**
 * What the delete dialog of {@link ViewerActions} draws: its props, with the copy of the image it would delete, and the
 * messages of its choices and of the Delete button that opens it.
 */
interface ViewerActionsDeletion<Msg> {
  readonly onConfirm: Msg;
  readonly onDelete: Msg;
  readonly onKeep: Msg;
  readonly props: AlertModalProps;
}

/**
 * What {@link ViewerActions} draws: the image on screen, its Details sheet, its favorite star and its delete dialog.
 */
export interface ViewerActionsOptions<Msg, Requirements> {
  readonly deletion: ViewerActionsDeletion<Msg>;
  readonly details: ViewerActionsDetails<Msg, Requirements>;
  readonly favorite: ViewerActionsFavorite<Msg>;
  readonly image: ViewerImage;
}

/**
 * The round trigger of the Details sheet, named "Details", and the sheet itself, whose close button is named "Close
 * details".
 */
const ViewerDetailsSheet = <Msg, Requirements>(h: Html.H<Msg>, details: ViewerActionsDetails<Msg, Requirements>) => {
  return Sheet<Msg, Requirements>(h, {
    onClose: details.onClose,
    onOpen: details.onOpen,
    props: {
      open: details.isOpen,
    },
    view: (drawer) => {
      return h.div.class(detailsStyles.details).children(
        drawer.trigger(h.button.attr('aria-label', 'Details').class(detailsStyles.summary)).children(InfoIcon(h)),
        SheetPanel<Msg, Requirements>(h, drawer, {
          closeLabel: 'Close details',
          content: details.content,
          label: 'Details',
        }),
      );
    },
  });
};

/**
 * The Delete button of the bar, named "Delete", which opens the delete dialog.
 */
const ViewerDeleteButton = <Msg>(h: Html.H<Msg>, onDelete: Msg) => {
  return h.button
    .attrs({
      'aria-label': 'Delete',
      type: 'button',
    })
    .class(styles.delete)
    .on('click', onDelete)
    .children(TrashIcon(h));
};

/**
 * The glass action bar under the image on screen, as the Remix bar lays it out: the favorite star and the Details sheet
 * of a finished image, then the Delete button, which opens the delete dialog drawn beside the bar. Focus goes back to
 * the Delete button as the dialog closes, since it had focus as the dialog opened.
 */
export const ViewerActions = <Msg, Requirements>(h: Html.H<Msg>, { deletion, details, favorite, image }: ViewerActionsOptions<Msg, Requirements>) => {
  const finished = Option.liftPredicate(image, (shown) => {
    return imageState(shown) === 'ready';
  });

  return [
    h.div.class(styles.actions).children(
      Option.match(finished, {
        onNone: () => {
          return [];
        },
        onSome: () => {
          return [FavoriteToggleStar(h, favorite), ViewerDetailsSheet(h, details)];
        },
      }),
      ViewerDeleteButton(h, deletion.onDelete),
    ),
    AlertModal(h, {
      icon: TrashIcon(h),
      onConfirm: deletion.onConfirm,
      onKeep: deletion.onKeep,
      props: deletion.props,
    }),
  ];
};
