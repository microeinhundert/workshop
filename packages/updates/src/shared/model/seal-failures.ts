import { Schema } from 'effect';

/**
 * The seal of an app of macOS does not hold: a file of it is not as it was when the app was signed, or it never was
 * signed. The message is what the Mac says of it, without the path of the app.
 */
export class SealBroken extends Schema.TaggedError<
  SealBroken,
  {
    readonly brand: unique symbol;
  }
>()('SealBroken', {
  message: Schema.String,
}) {}

/**
 * The program that knows of a seal could not be run to its end, or did not say what
 * it was asked for. That says nothing about the app: only a Mac has the program.
 */
export class SealUnchecked extends Schema.TaggedError<
  SealUnchecked,
  {
    readonly brand: unique symbol;
  }
>()('SealUnchecked', {
  message: Schema.String,
}) {}
