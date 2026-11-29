import type { Html } from '@effect/ui/html';
import { Function } from 'effect';

import type { ImageKey } from '#src/features/results/model/viewer-image.ts';
import { openedViewer, type ViewerPlace } from '#src/features/results/model/viewer-place.ts';
import { LibraryPageEvents, LibraryPageMessage } from '#src/features/results/pages/library-page/library-page-messages.ts';
import { type LibraryImagesProps, libraryViewerImages } from '#src/features/results/ui/library-images/library-images.ts';
import { LibraryViewer } from '#src/features/results/ui/library-viewer/library-viewer.ts';

/**
 * The request that the page's address name the given image, or none.
 */
export const requestedImage = (image: ImageKey | undefined) => {
  return LibraryPageEvents.RequestedImage({
    image,
  });
};

/**
 * The request that the address name the image that took the place of the one it names.
 */
export const replacedWith = (image: ImageKey | undefined) => {
  return LibraryPageMessage.ReplacedImage({
    image,
  });
};

/**
 * The page's message for the image of the listing at the given position.
 */
export const openedAt = (index: number) => {
  return LibraryPageMessage.OpenedImage({
    index,
  });
};

/**
 * Props of {@link LibraryPageViewer}: the library listing's props, and where the viewer is.
 */
interface LibraryPageViewerProps {
  readonly libraryImages: LibraryImagesProps;
  readonly place: ViewerPlace;
}

/**
 * Options of {@link LibraryPageViewer}: its `props`.
 */
export interface LibraryPageViewerOptions {
  readonly props: LibraryPageViewerProps;
}

/**
 * The viewer of the library's images, mounted for as long as the page so the saves, repeats and deletions of its
 * actions outlive the slide that asked for them: open while the address names one of them that the listing holds, or
 * the neighbour that took its place, at the image it shows.
 */
export const LibraryPageViewer = (h: Html.H<typeof LibraryPageMessage.Type>, options: LibraryPageViewerOptions) => {
  const { libraryImages, place } = options.props;

  return LibraryViewer(h, {
    onEmit: {
      DeletedImage: Function.constUndefined,
      RequestedClose: () => {
        return LibraryPageMessage.RequestedCloseViewer();
      },
      Showed: ({ index }) => {
        return LibraryPageMessage.ShowedViewer({
          index,
        });
      },
    },
    props: openedViewer(place, libraryViewerImages(libraryImages)),
  });
};
