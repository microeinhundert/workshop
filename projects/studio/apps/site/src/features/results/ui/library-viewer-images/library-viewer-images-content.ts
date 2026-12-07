import type { Html } from '@effect/ui/html';
import { Option, Struct } from 'effect';

import { ImageViewer } from '#src/features/results/ui/image-viewer/image-viewer.ts';
import { imageActions, type ImageActionsOptions, imageRetry, loadedActions } from '#src/features/results/ui/library-viewer-images/library-viewer-images-actions.ts';
import { LibraryViewerImagesMessage } from '#src/features/results/ui/library-viewer-images/library-viewer-images-messages.ts';
import { ViewerStage } from '#src/features/results/ui/viewer-stage/viewer-stage.ts';
import { PageHeaderBack } from '#src/shared/ui/page-header/page-header.ts';

/**
 * The message of the viewer's images once their strip showed the image at the given position.
 */
const showedAt = (index: number) => {
  return LibraryViewerImagesMessage.ShowedViewerImage({
    index,
  });
};

/**
 * The full-screen viewer of the images, open while the viewer's props say so, with the actions of the image on screen.
 */
const LibraryViewerImagesContentDialog = (h: Html.H<typeof LibraryViewerImagesMessage.Type>, options: ImageActionsOptions) => {
  const { viewer } = options.props;

  return ImageViewer(h, {
    actions: imageActions(h, options),
    onClose: LibraryViewerImagesMessage.RequestedCloseViewer(),
    onClosed: LibraryViewerImagesMessage.ClosedViewer(),
    onShow: showedAt,
    props: {
      ...Struct.pick(viewer, ['images', 'isPlaceholder', 'isWaiting', 'shown']),
      isDetailsOpen: options.props.model.isDetailsOpen,
      isOpen: viewer.open,
    },
    retry: imageRetry(h, options),
  });
};

/**
 * The view of the viewer's images: the full-screen `ImageViewer`, open while its props say so, at the image they place
 * on screen, with the actions of that image; or, with a `back` address, its stage as the page itself, led by the page's
 * back link, whose actions wait for the image to load.
 */
export const LibraryViewerImagesContent = (h: Html.H<typeof LibraryViewerImagesMessage.Type>, options: ImageActionsOptions) => {
  const { viewer } = options.props;
  const actions = imageActions(h, options);

  const stage = {
    ...Struct.pick(viewer, ['images', 'isPlaceholder', 'isWaiting', 'shown']),
    isDetailsOpen: options.props.model.isDetailsOpen,
  };

  return Option.match(Option.fromUndefinedOr(viewer.back), {
    onNone: () => {
      return LibraryViewerImagesContentDialog(h, options);
    },
    onSome: (href) => {
      return ViewerStage(h, {
        actions: loadedActions(stage.isPlaceholder, actions),
        close: PageHeaderBack(h, {
          props: {
            href,
          },
        }),
        onShow: showedAt,
        props: stage,
        retry: loadedActions(stage.isPlaceholder, imageRetry(h, options)),
      });
    },
  });
};
