import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * The choice whether to send reports could not be written down,
 * so the Launcher does not know of it when it is next opened.
 */
export class ChoiceNotKept extends Schema.TaggedError<
  ChoiceNotKept,
  {
    readonly brand: unique symbol;
  }
>()('ChoiceNotKept', {
  cause: ServerOnlyCause,
}) {}
