import { Schema } from 'effect';

/**
 * A stand-in for the error Node's own removal fails with, which names its code and the call of the system.
 */
export class RemovalRefused extends Schema.TaggedError<
  RemovalRefused,
  {
    readonly brand: unique symbol;
  }
>()('RemovalRefused', {
  code: Schema.String,
  message: Schema.String,
  syscall: Schema.String,
}) {}
