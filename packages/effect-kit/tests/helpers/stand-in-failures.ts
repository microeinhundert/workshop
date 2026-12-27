import { Runtime, Schema } from 'effect';

import { ServerOnlyCause } from '#src/shared/lib/server-only-cause.ts';

/**
 * A failure that names its exit code with Effect's runtime marker.
 */
export class RefusedWithThree extends Schema.TaggedError<
  RefusedWithThree,
  {
    readonly brand: unique symbol;
  }
>()('RefusedWithThree', {}) {
  /**
   * The exit code the failure names.
   */
  override get [Runtime.errorExitCode]() {
    return 3;
  }
}

/**
 * A stand-in failure whose message already says some of its text fields.
 */
export class CallRefused extends Schema.TaggedError<
  CallRefused,
  {
    readonly brand: unique symbol;
  }
>()('CallRefused', {
  kind: Schema.Literals(['auth', 'network']),
  message: Schema.String,
  operation: Schema.String,
  service: Schema.String,
}) {}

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

/**
 * A stand-in failure that holds what stopped it.
 */
export class CallStopped extends Schema.TaggedError<
  CallStopped,
  {
    readonly brand: unique symbol;
  }
>()('CallStopped', {
  cause: ServerOnlyCause,
  message: Schema.String,
  status: Schema.Finite,
}) {}

/**
 * A stand-in failure that is told by its message alone.
 */
export class StepFailed extends Schema.TaggedError<
  StepFailed,
  {
    readonly brand: unique symbol;
  }
>()('StepFailed', {
  message: Schema.String,
}) {}
