import { Schema } from 'effect';

/**
 * A command table's production list file holds a line that is not a regular expression: the file, and the problem with
 * the line. The Policy fails with it, so its fail mode answers the call.
 */
export class ProductionListInvalid extends Schema.TaggedError<
  ProductionListInvalid,
  {
    readonly brand: unique symbol;
  }
>()('ProductionListInvalid', {
  file: Schema.String,
  message: Schema.String,
}) {}
