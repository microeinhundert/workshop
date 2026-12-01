import { View } from '@effect/ui';
import type { AlertDialogParts } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { ChevronLeftIcon } from '@studio/icons/shared/ui/chevron-left.ts';
import { IconButton } from '@studio/ui/shared/ui/icon-button/icon-button.ts';
import { Modal, ModalPopup } from '@studio/ui/shared/ui/modal/modal.ts';
import { Option } from 'effect';

import type { ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { VIEWER_ID } from '#src/features/results/ui/image-viewer/viewer-id.ts';
import { ViewerStage, type ViewerStageProps } from '#src/features/results/ui/viewer-stage/viewer-stage.ts';

import styles from '#src/features/results/ui/image-viewer/image-viewer.module.css';

/**
 * Props of {@link ImageViewer}: whether it is open, which the page owns, and what its stage shows.
 */
export interface ImageViewerProps extends ViewerStageProps {
  readonly isOpen: boolean;
}

/**
 * Options of {@link ImageViewer}: its props, the slot for the image on screen, and the messages its close, the end of its
 * close and its strip send.
 */
interface ImageViewerOptions<Msg, Actions extends View.Children<Msg>> {
  readonly actions: (image: ViewerImage) => Actions;
  readonly onClose: Msg;
  readonly onClosed: Msg;
  readonly onShow: (index: number) => Msg;
  readonly props: ImageViewerProps;
}

/**
 * Options of {@link ImageViewerDialog}: the viewer's, and the parts of the kit's `Dialog` it draws with.
 */
interface ImageViewerDialogOptions<Msg, Actions extends View.Children<Msg>> extends ImageViewerOptions<Msg, Actions> {
  readonly parts: AlertDialogParts;
}

/**
 * Options of {@link ImageViewerClose}: the parts of the kit's `Dialog` it draws with.
 */
interface ImageViewerCloseOptions {
  readonly parts: AlertDialogParts;
}

/**
 * The back button that leaves the viewer (`#viewer-close`), as the dialog's close part.
 */
const ImageViewerClose = <Msg>(h: Html.H<Msg>, options: ImageViewerCloseOptions) => {
  return options.parts
    .close(
      IconButton(h, {
        props: {
          label: 'Close viewer',
          type: 'button',
        },
      }),
    )
    .attr('id', 'viewer-close')
    .children(ChevronLeftIcon(h));
};

/**
 * The viewer's dialog while it is shown: the backdrop and the popup with the stage, whose close control is the
 * dialog's close part.
 */
const ImageViewerDialog = <Msg, Actions extends View.Children<Msg>>(h: Html.H<Msg>, options: ImageViewerDialogOptions<Msg, Actions>) => {
  const { actions, onShow, parts: imageViewer, props } = options;
  const { isOpen: _isOpen, ...stage } = props;

  return Option.match(Option.fromUndefinedOr(imageViewer.portal(h.dialog.attr('aria-label', 'Image viewer'))), {
    onNone: () => {
      return View.text('');
    },
    onSome: (portal) => {
      return portal.children(
        imageViewer.backdrop(h.div.class(styles.backdrop)),
        imageViewer
          .initialFocus(
            ModalPopup(h, {
              parts: imageViewer,
            }).class(styles.popup),
          )
          .children(
            ViewerStage(h, {
              actions,
              close: ImageViewerClose(h, options),
              onShow,
              props: stage,
            }),
          ),
      );
    },
  });
};

/**
 * The full-screen viewer a grid opens over itself, as a modal dialog (`#viewer`, named "Image viewer") on the kit
 * `Dialog` of `Modal`: its back button (`#viewer-close`), the Escape key and Android's back gesture close it. Opening
 * it moves focus to its popup (the kit's `initialFocus` part), from which the strip of its stage is the next tab stop,
 * and closing it gives focus back to the tile that opened it. It grows and fades in as it opens and back out as it closes, without motion
 * under reduced motion, and stays on screen until its close has played out, so the page keeps its images in props
 * until then. `actions` fills the stage's slot for the image on screen.
 */
export const ImageViewer = <Msg, Actions extends View.Children<Msg>>(h: Html.H<Msg>, options: ImageViewerOptions<Msg, Actions>) => {
  return Modal(h, {
    onClose: options.onClose,
    onClosed: options.onClosed,
    props: {
      id: VIEWER_ID,
      open: options.props.isOpen,
    },
    view: (imageViewer) => {
      return ImageViewerDialog(h, {
        ...options,
        parts: imageViewer,
      });
    },
  });
};
