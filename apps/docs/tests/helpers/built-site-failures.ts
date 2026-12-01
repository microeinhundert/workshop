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
