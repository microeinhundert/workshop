import { Runtime, Schema } from 'effect';

/**
 * A stand-in Policy's failure.
 */
export class ForgeUnreachable extends Schema.TaggedError<
  ForgeUnreachable,
  {
    readonly brand: unique symbol;
  }
>()('ForgeUnreachable', {
  message: Schema.String,
}) {}

/**
 * A failure of another kind that names its exit code with Effect's marker.
 */
export class MarkedFailure extends Schema.TaggedError<
  MarkedFailure,
  {
    readonly brand: unique symbol;
  }
>()('MarkedFailure', {}) {
  /**
   * The exit code the failure names.
   */
  override get [Runtime.errorExitCode]() {
    return 3;
  }
}

/**
 * A stand-in failure with a field that is not text.
 */
export class ServiceRefused extends Schema.TaggedError<
  ServiceRefused,
  {
    readonly brand: unique symbol;
  }
>()('ServiceRefused', {
  message: Schema.String,
  status: Schema.Finite,
}) {}
