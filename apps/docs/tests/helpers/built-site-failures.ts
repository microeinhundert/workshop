import { Schema } from 'effect';

/**
 * A suite of the built site ran with no built site to read: the checkout has not been built yet.
 */
export class SiteNotBuilt extends Schema.TaggedError<
  SiteNotBuilt,
  {
    readonly brand: unique symbol;
  }
>()('SiteNotBuilt', {
  message: Schema.String,
}) {}

/**
 * The page filter a run was given (`DOCS_PAGES`) matches no page of the built site, which is built: a typo in the
 * filter, most likely.
 */
export class PageFilterMatchesNothing extends Schema.TaggedError<
  PageFilterMatchesNothing,
  {
    readonly brand: unique symbol;
  }
>()('PageFilterMatchesNothing', {
  message: Schema.String,
}) {}
