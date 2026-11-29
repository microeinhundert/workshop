import type { Html } from '@effect/ui/html';

import type { ImageKey } from '#src/features/results/model/viewer-image.ts';
import { openedViewer, type ViewerPlace } from '#src/features/results/model/viewer-place.ts';
import { type GroupPageContentProps, groupViewerImages } from '#src/features/results/pages/group-page/group-page-content.ts';
import { GroupPageEvents, GroupPageMessage } from '#src/features/results/pages/group-page/group-page-messages.ts';
import { LibraryViewer } from '#src/features/results/ui/library-viewer/library-viewer.ts';

/**
 * The request that the page's address name the given image, or none.
 */
export const requestedImage = (image: ImageKey | undefined) => {
  return GroupPageEvents.RequestedImage({
    image,
  });
};

/**
 * The request that the address name the image that took the place of the one it names.
 */
export const replacedWith = (image: ImageKey | undefined) => {
  return GroupPageMessage.ReplacedImage({
    image,
  });
};

/**
 * The page's message for the image of the grid at the given position.
 */
export const openedAt = (index: number) => {
  return GroupPageMessage.OpenedImage({
    index,
  });
};

/**
 * Props of {@link GroupPageViewer}: the page's content, and where the viewer is.
 */
interface GroupPageViewerProps {
  readonly content: GroupPageContentProps;
  readonly place: ViewerPlace;
}

/**
 * Options of {@link GroupPageViewer}: its `props`.
 */
export interface GroupPageViewerOptions {
  readonly props: GroupPageViewerProps;
}

/**
 * The viewer of the group's images, mounted for as long as the page so the saves, repeats and deletions of its
 * actions outlive the slide that asked for them: open while the address names one of the group's images, or the
 * neighbour that took its place, at the image it shows. Every deletion reaches the page, which leaves for the
 * groups when it emptied the group.
 */
export const GroupPageViewer = (h: Html.H<typeof GroupPageMessage.Type>, options: GroupPageViewerOptions) => {
  const { content, place } = options.props;

  return LibraryViewer(h, {
    onEmit: {
      DeletedImage: ({ emptiedGroup }) => {
        return GroupPageMessage.DeletedImageViewer({
          emptiedGroup,
        });
      },
      RequestedClose: () => {
        return GroupPageMessage.RequestedCloseViewer();
      },
      Showed: ({ index }) => {
        return GroupPageMessage.ShowedViewer({
          index,
        });
      },
    },
    props: openedViewer(place, groupViewerImages(content)),
  });
};
