import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * The Stage did not take a command: it is not running, or it answered with a refusal.
 */
export class StageCommandRefused extends Schema.TaggedError<
  StageCommandRefused,
  {
    readonly brand: unique symbol;
  }
>()('StageCommandRefused', {
  cause: ServerOnlyCause,
}) {}

/**
 * The process of the Stage has ended, though nobody asked it to.
 */
export class StageEnded extends Schema.TaggedError<
  StageEnded,
  {
    readonly brand: unique symbol;
  }
>()('StageEnded', {
  /**
   * Whether it ended with a fault: with another exit code than 0, or by a signal.
   */
  hasFault: Schema.Boolean,
  /**
   * The exit code or the signal it ended with, for the log.
   */
  status: Schema.String,
}) {}

/**
 * The Stage has started and runs, but has not answered in the time a start may
 * take. What kept the last attempt to reach it from an answer is its cause.
 */
export class StageNeverReady extends Schema.TaggedError<
  StageNeverReady,
  {
    readonly brand: unique symbol;
  }
>()('StageNeverReady', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}

/**
 * What answers on the Stage's port is not the Stage the Launcher started.
 */
export class StagePortTaken extends Schema.TaggedError<
  StagePortTaken,
  {
    readonly brand: unique symbol;
  }
>()('StagePortTaken', {}) {}
