import type { Html } from '@effect/ui/html';
import { Function } from 'effect';

import { openedViewer, type ViewerPlace } from '#src/features/results/model/viewer-place.ts';
import { type LibraryImagesProps, libraryViewerImages } from '#src/features/results/ui/library-images/library-images.ts';
import { LibraryViewer } from '#src/features/results/ui/library-viewer/library-viewer.ts';
import { LibraryPageMessage } from '#src/pages/library/library-page/library-page-messages.ts';

/**
 * Props of {@link LibraryPageViewer}: the library listing's props, and where the viewer is.
 */
interface LibraryPageViewerProps {
  readonly libraryImages: LibraryImagesProps;
  readonly place: ViewerPlace;
}

/**
 * Options of {@link LibraryPageViewer}.
 */
export interface LibraryPageViewerOptions {
  /**
   * The props of {@link LibraryPageViewer}.
   */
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
      Closed: () => {
        return LibraryPageMessage.ClosedViewer();
      },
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
