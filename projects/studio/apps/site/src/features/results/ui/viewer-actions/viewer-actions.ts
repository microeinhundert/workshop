import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { DownloadIcon } from '@microeinhundert/studio-icons/shared/ui/download.ts';
import { InfoIcon } from '@microeinhundert/studio-icons/shared/ui/info.ts';
import { RepeatIcon } from '@microeinhundert/studio-icons/shared/ui/repeat.ts';
import { TrashIcon } from '@microeinhundert/studio-icons/shared/ui/trash.ts';
import { ActionPill, ActionPillButton, ActionPillLink } from '@microeinhundert/studio-ui/shared/ui/action-pill/action-pill.ts';
import { AlertModal, type AlertModalProps } from '@microeinhundert/studio-ui/shared/ui/alert-modal/alert-modal.ts';
import { Sheet, SheetPanel, type SheetParts } from '@microeinhundert/studio-ui/shared/ui/sheet/sheet.ts';
import { Function, Option } from 'effect';

import { imageGeneration, imageState, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { FavoriteToggleStar } from '#src/features/results/ui/favorite-toggle/favorite-toggle.ts';
import { FileRoute } from '#src/shared/model/routes/file-route.ts';

/**
 * Props of {@link ViewerActions}: the image on screen, whether its Details sheet is open, whether its star shows a
 * favorite and the failure of the star's last save, and the props of its delete dialog, with the copy of the image it
 * would delete, and the props of its repeat dialog.
 */
export interface ViewerActionsProps {
  readonly deletion: AlertModalProps;
  readonly favoriteFailure: Option.Option<string>;
  readonly image: ViewerImage;
  readonly isDetailsOpen: boolean;
  readonly isFavorite: boolean;
  readonly repeat: AlertModalProps;
}

/**
 * Options of {@link ViewerActions}: the details its sheet holds, the messages that open and close the sheet, that close
 * the viewer as Escape does, of the star, of the Delete button and of the choices of the delete dialog and of the repeat dialog, and its props.
 */
export interface ViewerActionsOptions<Msg, Details extends View.Children<Msg>> {
  readonly details: Details;
  readonly onCloseDetails: Msg;
  readonly onConfirmDelete: Msg;
  readonly onConfirmRepeat: Msg;
  readonly onDelete: Msg;
  readonly onEscape: Msg;
  readonly onKeepDelete: Msg;
  readonly onKeepRepeat: Msg;
  readonly onOpenDetails: Msg;
  readonly onToggleFavorite: Msg;
  readonly props: ViewerActionsProps;
}

/**
 * Options of {@link ViewerActionsDetailsSheet}.
 */
interface ViewerActionsDetailsSheetOptions<Msg, Content extends View.Children<Msg>> {
  /**
   * The message that closes it.
   */
  readonly onClose: Msg;
  /**
   * The message that answers Escape.
   */
  readonly onEscape: Msg;
  /**
   * The message that opens it.
   */
  readonly onOpen: Msg;
  /**
   * Whether it is open.
   */
  readonly props: {
    readonly isOpen: boolean;
  };
  /**
   * The details it holds.
   */
  readonly view: Content;
}

/**
 * Options of {@link ViewerActionsDeleteButton}: the message a press sends.
 */
interface ViewerActionsDeleteButtonOptions<Msg> {
  readonly onPress: Msg;
}

/**
 * Options of {@link ViewerActionsDetailsTrigger}: the parts of the details sheet.
 */
interface ViewerActionsDetailsTriggerOptions {
  readonly parts: SheetParts;
}

/**
 * The round trigger of the Details sheet, named "Details".
 */
const ViewerActionsDetailsTrigger = <Msg>(h: Html.H<Msg>, options: ViewerActionsDetailsTriggerOptions) => {
  return options.parts
    .trigger(
      ActionPillButton(h, {
        props: {
          label: 'Details',
        },
      }),
    )
    .children(InfoIcon(h));
};

/**
 * The trigger of the Details sheet and the sheet itself, whose close button is named "Close details". Escape closes
 * the viewer, not only the sheet, so one press leaves it.
 */
const ViewerActionsDetailsSheet = <Msg, const Content extends View.Children<Msg>>(h: Html.H<Msg>, options: ViewerActionsDetailsSheetOptions<Msg, Content>) => {
  return Sheet(h, {
    onClose: options.onClose,
    onEscape: options.onEscape,
    onOpen: options.onOpen,
    props: {
      open: options.props.isOpen,
    },
    view: (drawer) => {
      return h.div.children(
        ViewerActionsDetailsTrigger(h, {
          parts: drawer,
        }),
        SheetPanel(h, {
          parts: drawer,
          props: {
            closeLabel: 'Close details',
            label: 'Details',
          },
          view: options.view,
        }),
      );
    },
  });
};

/**
 * The Delete button of the bar, named "Delete", which opens the delete dialog.
 */
const ViewerActionsDeleteButton = <Msg>(h: Html.H<Msg>, options: ViewerActionsDeleteButtonOptions<Msg>) => {
  return ActionPillButton(h, {
    props: {
      label: 'Delete',
      tone: 'danger',
    },
  })
    .on('click', options.onPress)
    .children(TrashIcon(h))
    .key('delete');
};

/**
 * Options of {@link ViewerActionsDownload}.
 */
interface ViewerActionsDownloadOptions {
  /**
   * The image whose original it downloads.
   */
  readonly props: ViewerImage;
}

/**
 * The Download link of the bar, named "Download", which saves the original of the image on screen.
 */
const ViewerActionsDownload = <Msg>(h: Html.H<Msg>, options: ViewerActionsDownloadOptions) => {
  return ActionPillLink(h, {
    props: {
      href: FileRoute.print(
        FileRoute.Download({
          params: imageGeneration(options.props),
        }),
      ),
      label: 'Download',
    },
  })
    .attr('download', '')
    .children(DownloadIcon(h))
    .key('download');
};

/**
 * The favorite star, the download and the Details sheet of a finished image.
 */
const ViewerActionsFinishedControls = <Msg, const Details extends View.Children<Msg>>(h: Html.H<Msg>, options: ViewerActionsOptions<Msg, Details>) => {
  const { favoriteFailure, image, isDetailsOpen, isFavorite } = options.props;

  return [
    FavoriteToggleStar(h, {
      onPress: options.onToggleFavorite,
      props: {
        failure: favoriteFailure,
        isFavorite,
      },
    }).key('favorite'),
    ViewerActionsDownload(h, {
      props: image,
    }),
    ViewerActionsDetailsSheet(h, {
      onClose: options.onCloseDetails,
      onEscape: options.onEscape,
      onOpen: options.onOpenDetails,
      props: {
        isOpen: isDetailsOpen,
      },
      view: options.details,
    }),
  ];
};

/**
 * The controls of a finished image; nothing while the image on screen is not finished.
 */
const ViewerActionsFinished = <Msg, const Details extends View.Children<Msg>>(h: Html.H<Msg>, options: ViewerActionsOptions<Msg, Details>) => {
  const finished = Option.liftPredicate(options.props.image, (shown) => {
    return imageState(shown) === 'ready';
  });

  return Option.match(finished, {
    onNone: Function.constant([]),
    onSome: () => {
      return ViewerActionsFinishedControls(h, options);
    },
  });
};

/**
 * The glass action bar under the image on screen: the favorite star, the download and the Details sheet
 * of a finished image, then the Delete button, which opens the delete dialog drawn beside the bar, and the repeat dialog,
 * which the details' Repeat and a failed image's Try again open. Focus goes back to
 * the Delete button as the dialog closes, since it had focus as the dialog opened. The star and the Delete button are
 * keyed: the controls before Delete come and go with the image's state, and unkeyed siblings would match by position,
 * so Delete would lose its node, and its focus, when the image turns finished or not.
 */
export const ViewerActions = <Msg, const Details extends View.Children<Msg>>(h: Html.H<Msg>, options: ViewerActionsOptions<Msg, Details>) => {
  return [
    ActionPill(h, {
      view: [
        ...ViewerActionsFinished(h, options),
        ViewerActionsDeleteButton(h, {
          onPress: options.onDelete,
        }),
      ],
    }),
    AlertModal(h, {
      icon: TrashIcon(h),
      key: 'delete-dialog',
      onConfirm: options.onConfirmDelete,
      onKeep: options.onKeepDelete,
      props: options.props.deletion,
    }),
    AlertModal(h, {
      icon: RepeatIcon(h),
      key: 'repeat-dialog',
      onConfirm: options.onConfirmRepeat,
      onKeep: options.onKeepRepeat,
      props: options.props.repeat,
    }),
  ];
};
