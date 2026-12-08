import type { Html } from '@effect/ui/html';
import { Function, Option } from 'effect';

import { selectedGenerations } from '#src/features/results/model/image-selection.ts';
import { type LibraryImagesProps, libraryViewerImages } from '#src/features/results/ui/library-images/library-images.ts';
import { LibrarySelection } from '#src/features/results/ui/library-selection/library-selection.ts';
import { LibraryPageMessage } from '#src/pages/library/library-page/library-page-messages.ts';
import type { ImageKey } from '#src/shared/model/image-key.ts';

/**
 * Props of {@link LibraryPageSelection}: the library listing's props, and the keys of the images selected, none while the
 * page does not select images.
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
 * The selection of the library's images while the page selects them: its bar, which downloads or deletes the images of
 * the page that are selected, and nothing otherwise.
 */
export const LibraryPageSelection = (h: Html.H<typeof LibraryPageMessage.Type>, options: LibraryPageSelectionOptions) => {
  const { libraryImages, selection } = options.props;

  return Option.match(selection, {
    onNone: Function.constant([]),
    onSome: (keys) => {
      return [
        LibrarySelection(h, {
          onEmit: {
            ChangedBusy: ({ isBusy }) => {
              return LibraryPageMessage.ChangedBusySelected({
                isBusy,
              });
            },
            Deleted: ({ deleted }) => {
              return LibraryPageMessage.DeletedSelected({
                deleted,
              });
            },
            Ended: () => {
              return LibraryPageMessage.EndedSelected();
            },
          },
          props: {
            generations: selectedGenerations(libraryViewerImages(libraryImages).images, keys),
          },
        }),
      ];
    },
  });
};
