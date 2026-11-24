import { Schema } from 'effect';

import { FAILURE_FIELDS } from '#src/shared/model/failure-fields.ts';

/**
 * A page transition did not play: the browser skipped it, or the page update it animated failed, which the frame
 * commit reports itself.
 */
export class TransitionSkipped extends Schema.TaggedError<
  TransitionSkipped,
  {
    readonly brand: unique symbol;
  }
>()('TransitionSkipped', FAILURE_FIELDS) {}
