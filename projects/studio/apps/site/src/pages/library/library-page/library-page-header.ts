import type { Html } from '@effect/ui/html';

import { libraryLabel, librarySubline } from '#src/features/generations/model/library-display.ts';
import { LibraryFilterSwitch } from '#src/features/results/ui/library-filter-switch/library-filter-switch.ts';
import { LibraryImagesCount, type LibraryImagesProps } from '#src/features/results/ui/library-images/library-images.ts';
import { LibrarySearchForm } from '#src/features/results/ui/library-search-form/library-search-form.ts';
import type { LibraryQuery } from '#src/shared/model/library-query.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';

/**
 * Props of {@link LibraryPageHeader}: the library query it lists, whose filter it labels and whose search it shows, and
 * its listing, whose count it states.
 */
export interface LibraryPageHeaderProps {
  readonly libraryImages: LibraryImagesProps;
  readonly query: LibraryQuery;
}

/**
 * Options of {@link LibraryPageHeader}.
 */
export interface LibraryPageHeaderOptions<Msg> {
  /**
   * The message the search field sends with the words typed into it.
   */
  readonly onSearch: (search: string) => Msg;
  /**
   * The props of {@link LibraryPageHeader}.
   */
  readonly props: LibraryPageHeaderProps;
}

/**
 * The header of the library: the label of its filter, the count of the images listed, the search of their prompts and
 * the filter switch.
 */
export const LibraryPageHeader = <Msg>(h: Html.H<Msg>, options: LibraryPageHeaderOptions<Msg>) => {
  const { libraryImages, query } = options.props;
  const { filter, search } = query;

  return PageHeader(h, {
    controls: [
      LibrarySearchForm(h, {
        onSubmit: options.onSearch,
        props: {
          filter,
          search,
        },
      }),
      LibraryFilterSwitch(h, {
        props: {
          query,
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
