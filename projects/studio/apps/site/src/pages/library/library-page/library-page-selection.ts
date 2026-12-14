import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { Function, Option } from 'effect';

import { selectedGenerations } from '#src/features/results/model/image-selection.ts';
import { type LibraryImagesProps, libraryViewerImages } from '#src/features/results/ui/library-images/library-images.ts';
import type { LibrarySelectionEvents } from '#src/features/results/ui/library-selection/library-selection-messages.ts';
import { LibrarySelection } from '#src/features/results/ui/library-selection/library-selection.ts';
import { LibraryPageMessage } from '#src/pages/library/library-page/library-page-messages.ts';
import type { ImageKey } from '#src/shared/model/image-key.ts';

/**
 * Props of {@link LibraryPageSelection}: the library listing's props, and the keys of the images selected, none while
 * the page does not select images.
 */
interface LibraryPageSelectionProps {
  readonly libraryImages: LibraryImagesProps;
  readonly selection: Option.Option<readonly ImageKey[]>;
}

/**
 * Options of {@link LibraryPageSelection}.
 */
export interface LibraryPageSelectionOptions {
  /**
   * The props of {@link LibraryPageSelection}.
   */
  readonly props: LibraryPageSelectionProps;
}

/**
 * The page's messages for the events of its selection's bar.
 */
const SELECTION_EVENTS: View.Child.EmitHandlers<typeof LibrarySelectionEvents.Type, typeof LibraryPageMessage.Type> = {
  Deleted: ({ deleted }) => {
    return LibraryPageMessage.DeletedSelected({
      deleted,
    });
  },
  Ended: () => {
    return LibraryPageMessage.EndedSelected();
  },
  EndedRun: () => {
    return LibraryPageMessage.EndedRunSelected();
  },
  StartedRun: () => {
    return LibraryPageMessage.StartedRunSelected();
  },
};

/**
 * The selection of the library's images while the page selects them: its bar, which downloads or deletes the images of
 * the page that are selected, and nothing otherwise. A bar that fails ends selecting (`FailedSelection`), so a run that
 * died cannot leave Select turned off.
 */
export const LibraryPageSelection = (h: Html.H<typeof LibraryPageMessage.Type>, options: LibraryPageSelectionOptions) => {
  const { libraryImages, selection } = options.props;

  return Option.match(selection, {
    onNone: Function.constant([]),
    onSome: (keys) => {
      return [
        LibrarySelection(h, {
          onEmit: SELECTION_EVENTS,
          onFailure: () => {
            return LibraryPageMessage.FailedSelection();
          },
          props: {
            generations: selectedGenerations(libraryViewerImages(libraryImages).images, keys),
          },
        }),
      ];
    },
  });
};
