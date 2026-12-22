import { Schema } from 'effect';

/**
 * The page generator a contribution's test run starts with ended with another exit code than 0, having said why on
 * standard error, or was ended by a signal.
 */
export class PagesNotGenerated extends Schema.TaggedError<
  PagesNotGenerated,
  {
    readonly brand: unique symbol;
  }
>()('PagesNotGenerated', {
  message: Schema.String,
}) {}
