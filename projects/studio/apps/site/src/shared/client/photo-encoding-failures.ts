import { Schema } from 'effect';

import { FAILURE_FIELDS } from '#src/shared/model/failure-fields.ts';

/**
 * The window could not decode a photo or encode it as a JPEG, such as a format its image decoder does not read; the
 * chosen photo then goes up as it is.
 */
export class PhotoNotEncoded extends Schema.TaggedError<
  PhotoNotEncoded,
  {
    readonly brand: unique symbol;
  }
>()('PhotoNotEncoded', FAILURE_FIELDS) {}
