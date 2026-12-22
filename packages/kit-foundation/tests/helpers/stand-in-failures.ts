import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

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
 * A stand-in failure whose message is the whole report of a step.
 */
export class StepFailed extends Schema.TaggedError<
  StepFailed,
  {
    readonly brand: unique symbol;
  }
>()('StepFailed', {
  message: Schema.String,
}) {}
