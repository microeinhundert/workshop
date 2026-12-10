import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * Axe could not check a page: the page closed or crashed, or the analysis threw. The message names the page.
 */
export class AxeCheckFailed extends Schema.TaggedError<
  AxeCheckFailed,
  {
    readonly brand: unique symbol;
  }
>()('AxeCheckFailed', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}
