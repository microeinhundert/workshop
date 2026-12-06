import type { Html } from '@effect/ui/html';

import { libraryLabel, librarySubline } from '#src/features/generations/model/library-display.ts';
import { LibraryFilterSwitch } from '#src/features/results/ui/library-filter-switch/library-filter-switch.ts';
import { LibraryImagesCount, type LibraryImagesProps } from '#src/features/results/ui/library-images/library-images.ts';
import type { LibraryFilter } from '#src/shared/model/library-filter.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';

/**
 * Props of {@link LibraryPageHeader}: the filter it lists and its listing, whose count it states.
 */
export interface LibraryPageHeaderProps {
  readonly filter: LibraryFilter;
  readonly libraryImages: LibraryImagesProps;
}

/**
 * Options of {@link LibraryPageHeader}.
 */
export interface LibraryPageHeaderOptions {
  /**
   * The props of {@link LibraryPageHeader}.
   */
  readonly props: LibraryPageHeaderProps;
}

/**
 * The header of the library: the label of its filter, the count of the images listed and the filter switch.
 */
export const LibraryPageHeader = <Msg>(h: Html.H<Msg>, options: LibraryPageHeaderOptions) => {
  const { filter, libraryImages } = options.props;

  return PageHeader(h, {
    controls: [
      LibraryFilterSwitch(h, {
        props: {
          filter,
        },
      }),
    ],
    facts: LibraryImagesCount(h, {
      props: libraryImages,
    }),
    props: {
      subline: librarySubline(filter),
      title: libraryLabel(filter),
    },
  });
};
