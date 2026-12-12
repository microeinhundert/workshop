import type { Html } from '@effect/ui/html';
import { CheckIcon } from '@microeinhundert/studio-icons/shared/ui/check.ts';
import { ButtonControl } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';

import { libraryLabel, librarySubline } from '#src/features/generations/model/library-display.ts';
import { LibraryFilterSwitch } from '#src/features/results/ui/library-filter-switch/library-filter-switch.ts';
import { LibraryImagesCount, type LibraryImagesProps } from '#src/features/results/ui/library-images/library-images.ts';
import { LibrarySearchForm } from '#src/features/results/ui/library-search-form/library-search-form.ts';
import type { LibraryQuery } from '#src/shared/model/library-query.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';

import styles from '#src/pages/library/library-page/library-page-header.module.css';

/**
 * Props of {@link LibraryPageHeader}: the library query it lists, whose filter it labels and whose search it shows, its
 * listing, whose count it states, and whether the page selects images, which its Select button marks as pressed, and
 * whether a download or a deletion of them runs, which turns it off.
 */
export interface LibraryPageHeaderProps {
  readonly isSelecting: boolean;
  readonly isSelectionBusy: boolean;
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
   * The message the Select button sends: it starts selecting images or ends it.
   */
  readonly onSelect: Msg;
  /**
   * The props of {@link LibraryPageHeader}.
   */
  readonly props: LibraryPageHeaderProps;
}

/**
 * The button that starts selecting images and, pressed again, ends it, marked as pressed while the page selects. On a
 * phone it shows its check alone, to leave the search field its room; its name stays.
 */
const LibraryPageSelectButton = <Msg>(h: Html.H<Msg>, options: LibraryPageHeaderOptions<Msg>) => {
  return ButtonControl(h, {
    onPress: options.onSelect,
    props: {
      disabled: options.props.isSelectionBusy,
      focusableWhenDisabled: true,
      type: 'button',
      variant: 'secondary',
    },
  })
    .attr('aria-pressed', String(options.props.isSelecting))
    .class(styles.toggle)
    .children(CheckIcon(h), h.span.class(styles.label).children('Select'));
};

/**
 * The header of the library: the label of its filter, the count of the images listed, the search of their prompts, the
 * button that selects images and the filter switch.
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
      LibraryPageSelectButton(h, options),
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
