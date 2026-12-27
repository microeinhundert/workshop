import { Schema } from 'effect';

/**
 * A failure a route of the tests declares, with a field its schema writes in another form than it holds.
 */
export class SeatTaken extends Schema.TaggedError<
  SeatTaken,
  {
    readonly brand: unique symbol;
  }
>()('SeatTaken', {
  row: Schema.FiniteFromString,
}) {}
