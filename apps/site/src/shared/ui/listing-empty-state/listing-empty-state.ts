import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { Eyebrow } from '@studio/ui/shared/ui/eyebrow/eyebrow.ts';
import { Array } from 'effect';

import type { EmptyListingCopy } from '#src/shared/model/empty-listing-copy.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';

import styles from '#src/shared/ui/listing-empty-state/listing-empty-state.module.css';

/**
 * How many faded tiles the backdrop of an empty listing shows, three rows of three.
 */
const GHOST_TILES = 9;

/**
 * The faded grid of empty tiles behind an empty listing, the outline of what will fill it.
 */
const ListingEmptyStateGhosts = <Msg>(h: Html.H<Msg>) => {
  return h.span
    .attr('aria-hidden', 'true')
    .class(styles.ghosts)
    .children(
      Array.makeBy(GHOST_TILES, (index) => {
        return h.span.key(`${index}`).class(styles.ghost);
      }),
    );
};

/**
 * Props of {@link ListingEmptyState}: the copy it shows, and whether it stands below other content of the page (a form or
 * tools), where it needs no room for the page's heading and centres itself in the space that is left.
 */
export interface ListingEmptyStateProps extends EmptyListingCopy {
  readonly isBelowContent?: boolean;
}

/**
 * Options of {@link ListingEmptyState}: its action and icon, and the copy it shows, as its `props`.
 */
export interface ListingEmptyStateOptions<Msg, Icon extends View.Children<Msg>, Action extends View.Children<Msg> = readonly []> {
  readonly action?: Action;
  readonly icon: Icon;
  readonly props: ListingEmptyStateProps;
}

/**
 * The placeholder shown while a listing, such as the library, its favorites or the groups, is empty: the listing's
 * `icon` in a glowing glass lens over a faded grid of empty tiles, the note, the title and the explanation of its
 * `copy`, and the `action` onward, if the listing has one.
 */
export const ListingEmptyState = <Msg, const Icon extends View.Children<Msg>, const Action extends View.Children<Msg> = readonly []>(h: Html.H<Msg>, options: ListingEmptyStateOptions<Msg, Icon, Action>) => {
  const copy = options.props;

  return PageInset(h, PAGE_INSET.full).children(
    h.section
      .attr('id', 'empty-state')
      .class(styles.empty, copy.isBelowContent === true && styles.below)
      .children(
        h.div.class(styles.art).children(ListingEmptyStateGhosts(h), h.span.attr('aria-hidden', 'true').class(styles.lens).children(options.icon)),
        Eyebrow(h).class(styles.note).children(copy.note),
        h.h2.class(styles.title).children(copy.title),
        h.p.class(styles.text).children(copy.text),
        options.action ?? [],
      ),
  );
};
