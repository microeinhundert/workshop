import type { Html } from '@effect/ui/html';
import { ChevronLeftIcon } from '@microeinhundert/studio-icons/shared/ui/chevron-left.ts';
import { ChevronRightIcon } from '@microeinhundert/studio-icons/shared/ui/chevron-right.ts';
import { ButtonLink } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { Function, Option } from 'effect';

import type { ListingCursor } from '#src/shared/model/listing-cursor.ts';
import { type ListingStart, startsAtNewest } from '#src/shared/model/listing-start.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';

import styles from '#src/shared/ui/listing-pagination/listing-pagination.module.css';

/**
 * Props of {@link ListingPagination}: the address of the listing's page after a cursor or, without one, of its newest
 * page, the cursors of the next, older page and of the previous, newer page, if any, and where the shown page starts.
 */
export interface ListingPaginationProps {
  readonly hrefAfter: (cursor?: ListingCursor) => string;
  readonly next: Option.Option<ListingCursor>;
  readonly previous: Option.Option<ListingCursor>;
  readonly start: ListingStart;
}

/**
 * Options of {@link ListingPaginationLink}.
 */
interface ListingPaginationLinkOptions {
  /**
   * Where it leads.
   */
  readonly props: {
    readonly href: string;
  };
}

/**
 * The secondary pill link of the pagination to `href`; the caller chains its label and chevron.
 */
const ListingPaginationLink = <Msg>(h: Html.H<Msg>, options: ListingPaginationLinkOptions) => {
  return ButtonLink(h, {
    props: {
      href: options.props.href,
      variant: 'secondary',
    },
  }).class(styles.link);
};

/**
 * Options of {@link ListingPagination} and of its links.
 */
export interface ListingPaginationOptions {
  /**
   * The props of {@link ListingPagination}.
   */
  readonly props: ListingPaginationProps;
}

/**
 * The link back to the newest entries, on a page that starts later.
 */
const newestLink = <Msg>(h: Html.H<Msg>, options: ListingPaginationOptions) => {
  const { props } = options;

  if (startsAtNewest(props.start)) {
    return [];
  }

  return [
    ListingPaginationLink(h, {
      props: {
        href: props.hrefAfter(),
      },
    }).children(ChevronLeftIcon(h), 'Newest'),
  ];
};

/**
 * The link back to newer entries, when some precede the page.
 */
const newerLink = <Msg>(h: Html.H<Msg>, options: ListingPaginationOptions) => {
  const { props } = options;

  return Option.match(props.previous, {
    onNone: Function.constant([]),
    onSome: (cursor) => {
      return [
        ListingPaginationLink(h, {
          props: {
            href: props.hrefAfter(cursor),
          },
        }).children(ChevronLeftIcon(h), 'Newer'),
      ];
    },
  });
};

/**
 * The link on to older entries, when more follow.
 */
const olderLink = <Msg>(h: Html.H<Msg>, options: ListingPaginationOptions) => {
  const { props } = options;

  return Option.match(props.next, {
    onNone: Function.constant([]),
    onSome: (cursor) => {
      return [
        ListingPaginationLink(h, {
          props: {
            href: props.hrefAfter(cursor),
          },
        })
          .attr('id', 'more')
          .children('Older', ChevronRightIcon(h)),
      ];
    },
  });
};

/**
 * The paging links under a listing, as glass pills pointing the way they page: back to the newest entries when the page
 * starts later, back to newer entries when some precede it, and on to older entries when more follow.
 */
export const ListingPagination = <Msg>(h: Html.H<Msg>, options: ListingPaginationOptions) => {
  return PageInset(h, PAGE_INSET.full).children(h.div.class(styles.pagination).children(...newestLink(h, options), ...newerLink(h, options), ...olderLink(h, options)));
};
