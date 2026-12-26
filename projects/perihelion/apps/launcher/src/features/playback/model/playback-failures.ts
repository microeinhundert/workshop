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
