import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A motion that stopped before it played out: another replaced it, or its element left.
 */
export class MotionCutShort extends Schema.TaggedError<
  MotionCutShort,
  {
    readonly brand: unique symbol;
  }
>()('MotionCutShort', {
  cause: ServerOnlyCause,
}) {}
