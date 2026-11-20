import { Schema } from 'effect';

/**
 * The Site's dev server did not come up: it exited or stayed silent, and `output` holds what it last printed.
 */
export class SiteStartFailed extends Schema.TaggedError<SiteStartFailed, { readonly brand: unique symbol }>()('SiteStartFailed', {
  message: Schema.String,
  output: Schema.String,
}) {}
