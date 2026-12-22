import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A reading of a command line that stopped on a thrown error: a limit the line exceeds, or a defect of the parser,
 * which the Policy dies of, so that its fail mode answers the call, names the problem and advises no retry, rather than
 * reading it as a line that reaches nothing. Its message names the error, and its cause is the thrown value, or, where
 * the parser caught it, what the parser says of it (`ParseStop`).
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
