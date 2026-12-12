import type { Html } from '@effect/ui/html';
import { SearchIcon } from '@microeinhundert/studio-icons/shared/ui/search.ts';
import { FORM_FIELD_CONTROL, FormField } from '@microeinhundert/studio-ui/shared/ui/form-field/form-field.ts';
import { FormControl } from '@microeinhundert/studio-ui/shared/ui/form/form.ts';
import { Function, Option, Predicate, Record } from 'effect';

import type { LibraryFilter } from '#src/shared/model/library-filter.ts';
import { type LibrarySearch, MAX_LIBRARY_SEARCH_LENGTH } from '#src/shared/model/library-search.ts';
import { libraryPageHref } from '#src/shared/ui/listing-pages.ts';

import styles from '#src/features/results/ui/library-search-form/library-search-form.module.css';

/**
 * Props of {@link LibrarySearchForm}: the filter the library shows, which a search keeps, and the words it searches
 * for, if any.
 */
export interface LibrarySearchFormProps {
  readonly filter: LibraryFilter;
  readonly search: LibrarySearch | undefined;
}

/**
 * Options of the parts of {@link LibrarySearchForm}.
 */
interface LibrarySearchFormPartOptions {
  /**
   * The props of the form the part belongs to.
   */
  readonly props: LibrarySearchFormProps;
}

/**
 * Options of {@link LibrarySearchForm}.
 */
export interface LibrarySearchFormOptions<Msg> extends LibrarySearchFormPartOptions {
  /**
   * The message a submit sends with the words typed into the field, as typed.
   */
  readonly onSubmit: (search: string) => Msg;
}

/**
 * The favorites filter as a hidden field, so a search submitted without JavaScript keeps it; none for every image.
 */
const LibrarySearchFormFilter = <Msg>(h: Html.H<Msg>, options: LibrarySearchFormPartOptions) => {
  const { filter } = options.props;

  if (Predicate.isUndefined(filter)) {
    return [];
  }

  return [
    h.input.attrs({
      name: 'filter',
      type: 'hidden',
      value: filter,
    }),
  ];
};

/**
 * The words field: a search box with an icon in front of it, labelled for assistive technology only, which takes at
 * most the words a search accepts and starts with the words the library is narrowed by.
 */
const LibrarySearchFormWords = <Msg>(h: Html.H<Msg>, options: LibrarySearchFormPartOptions) => {
  return FormField(h, {
    control: (field) => {
      return field
        .control(h.input)
        .attrs({
          autocomplete: 'off',
          maxlength: `${MAX_LIBRARY_SEARCH_LENGTH}`,
          name: 'search',
          placeholder: 'Search',
          type: 'search',
          value: options.props.search,
        })
        .class(FORM_FIELD_CONTROL, styles.field);
    },
    icon: SearchIcon(h),
    key: 'search',
    props: {
      label: 'Search prompts',
      labelHidden: true,
    },
  });
};

/**
 * The search of the library's prompts: a form of one search field in the page's controls. Submitting it sends the words
 * typed with `onSubmit`, so the page writes them into its address; without JavaScript the form submits them by GET to
 * the library's address, with the filter it keeps. It is keyed by the words it shows, so a search the address changes
 * (Back, "Clear search") shows its own words.
 */
export const LibrarySearchForm = <Msg>(h: Html.H<Msg>, options: LibrarySearchFormOptions<Msg>) => {
  return FormControl(h, {
    key: options.props.search ?? '',
    onSubmit: ({ fields }) => {
      return options.onSubmit(Option.getOrElse(Record.get(fields, 'search'), Function.constant('')));
    },
    view: (form) => {
      return form
        .root(h.form)
        .attrs({
          action: libraryPageHref({}),
          'aria-label': 'Search the library',
          method: 'get',
          role: 'search',
        })
        .class(styles.search)
        .children(...LibrarySearchFormFilter(h, options), LibrarySearchFormWords(h, options));
    },
  });
};
