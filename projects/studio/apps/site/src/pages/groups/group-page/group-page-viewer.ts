import type { Html } from '@effect/ui/html';

import { openedViewer, type ViewerPlace } from '#src/features/results/model/viewer-place.ts';
import { LibraryViewer } from '#src/features/results/ui/library-viewer/library-viewer.ts';
import { type GroupPageContentProps, groupViewerImages } from '#src/pages/groups/group-page/group-page-content.ts';
import { GroupPageMessage } from '#src/pages/groups/group-page/group-page-messages.ts';

/**
 * Props of {@link GroupPageViewer}: the page's content, and where the viewer is.
 */
interface GroupPageViewerProps {
  readonly content: GroupPageContentProps;
  readonly place: ViewerPlace;
}

/**
 * Options of {@link GroupPageViewer}.
 */
export interface GroupPageViewerOptions {
  /**
   * The props of {@link GroupPageViewer}.
   */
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
      Closed: () => {
        return GroupPageMessage.ClosedViewer();
      },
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
