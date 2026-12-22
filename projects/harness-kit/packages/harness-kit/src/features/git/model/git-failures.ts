import { Schema } from 'effect';

/**
 * A git read that gave no answer: git could not be started, was ended by a signal, ran out of time or printed something
 * else than what it was asked for. A Policy that needs the answer fails with it, so its fail mode decides the call,
 * rather than reading it as a value that is unset.
 */
export class GitReadFailed extends Schema.TaggedError<
  GitReadFailed,
  {
    readonly brand: unique symbol;
  }
>()('GitReadFailed', {
  message: Schema.String,
}) {}
