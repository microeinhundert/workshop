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
>()('StageEnded', {}) {}

/**
 * What answers on the Stage's port is not the Stage the Launcher started.
 */
export class StagePortTaken extends Schema.TaggedError<
  StagePortTaken,
  {
    readonly brand: unique symbol;
  }
>()('StagePortTaken', {}) {}
