import type { Html } from '@effect/ui/html';

import { ListingContent } from '#src/features/generations/ui/listing-content/listing-content.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';

/**
 * Props of {@link ListingFailure}: the copy of the failure.
 */
export interface ListingFailureProps {
  readonly message: string;
}

/**
 * Options of {@link ListingFailure}: its `props`.
 */
export interface ListingFailureOptions {
  readonly props: ListingFailureProps;
}

/**
 * A listing whose query failed before it held a page: the failure's copy as an alert where the grid would start.
 */
export const ListingFailure = <Msg>(h: Html.H<Msg>, options: ListingFailureOptions) => {
  return ListingContent(h).children(PageInset(h, PAGE_INSET.full).children(h.p.attr('role', 'alert').children(options.props.message)));
};
