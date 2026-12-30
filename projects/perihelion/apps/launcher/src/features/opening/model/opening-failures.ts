import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * The choice whether the Opening plays could not be written down, so it is forgotten once the Launcher closes.
 */
export class OpeningNotKept extends Schema.TaggedError<
  OpeningNotKept,
  {
    readonly brand: unique symbol;
  }
>()('OpeningNotKept', {
  cause: ServerOnlyCause,
}) {}
