import { Schema } from 'effect';

import { FAILURE_FIELDS } from '#src/shared/model/failure-fields.ts';

/**
 * The session storage that marks a reload made for a chunk could not be read or written, as in a browser that blocks
 * site data.
 */
export class ReloadMarkUnavailable extends Schema.TaggedError<
  ReloadMarkUnavailable,
  {
    readonly brand: unique symbol;
  }
>()('ReloadMarkUnavailable', FAILURE_FIELDS) {}
