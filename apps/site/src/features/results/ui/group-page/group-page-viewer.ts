import type { Html } from '@effect/ui/html';
import { Option } from 'effect';

import { type ViewerPlace, viewerPosition } from '#src/features/results/model/viewer-place.ts';
import { type GroupPageContentProps, groupViewerImages } from '#src/features/results/ui/group-page/group-page-content.ts';
import { GroupPageMessage, type GroupPageModel, type GroupPageProps } from '#src/features/results/ui/group-page/group-page-messages.ts';
import { LibraryViewer } from '#src/features/results/ui/library-viewer/library-viewer.ts';

/**
 * Where the viewer of the group's page is: at the image its address names, and the position it last showed.
 */
export const placeOf = (props: typeof GroupPageProps.Type, model: typeof GroupPageModel.Type): ViewerPlace => {
  return {
    index: model.shownAt,
    key: Option.fromUndefinedOr(props.image),
  };
};

/**
 * The viewer of the group's images, mounted for as long as the page so the saves, repeats and deletions of its
 * actions outlive the slide that asked for them: open while the address names one of the group's images, or the
 * neighbour that took its place, at the image it shows. A deletion that empties the group reaches the page, which
 * leaves for the groups.
 */
export const GroupPageViewer = (h: Html.H<typeof GroupPageMessage.Type>, content: GroupPageContentProps, place: ViewerPlace) => {
  const viewerImages = groupViewerImages(content);
  const position = viewerPosition(place, viewerImages.images);

  return LibraryViewer(h, {
    onEmit: {
      DeletedImage: ({ emptiedGroup }) => {
        return Option.getOrUndefined(
          Option.liftPredicate(GroupPageMessage.EmptiedGroup(), () => {
            return emptiedGroup;
          }),
        );
      },
      RequestedClose: () => {
        return GroupPageMessage.RequestedCloseViewer();
      },
      Showed: ({ index }) => {
        return GroupPageMessage.ShowedImage({
          index,
        });
      },
    },
    props: {
      ...viewerImages,
      open: Option.isSome(place.key) && Option.isSome(position),
      shown: Option.getOrElse(position, () => {
        return 0;
      }),
    },
  });
};
