import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * React Doctor gave no answer about the React code: its configuration does not load, it did not run to its end, or it
 * wrote no report this package can read. The message says which, and why; its cause is what the load threw or what the
 * run or the reading failed with, none where the run ended and its own words say it.
 */
export class ReactDoctorUnanswered extends Schema.TaggedError<
  ReactDoctorUnanswered,
  {
    readonly brand: unique symbol;
  }
>()('ReactDoctorUnanswered', {
  cause: ServerOnlyCause.pipe(Schema.optionalKey),
  message: Schema.String,
}) {}
