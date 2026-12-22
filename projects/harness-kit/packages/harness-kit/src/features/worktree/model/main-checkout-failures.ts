import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A reading of a command line that stopped on an error that is no limit the line exceeds: a defect of the parser. The
 * Policy fails with it, so that its fail mode answers the call and names the problem, rather than reading it as a line
 * that reaches nothing. Its message names the error, and its cause is the thrown value.
 */
export class LineReadFailed extends Schema.TaggedError<
  LineReadFailed,
  {
    readonly brand: unique symbol;
  }
>()('LineReadFailed', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}
