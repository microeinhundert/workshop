import { Schema } from 'effect';

import { FAILURE_FIELDS } from '#src/shared/model/failure-fields.ts';

/**
 * Something the widget asked of the host that shows it did not succeed: the host refused or failed a tool call or a
 * file upload, or the tool it called failed. The message says why, in words the user is shown.
 */
export class HostRequestFailed extends Schema.TaggedError<
  HostRequestFailed,
  {
    readonly brand: unique symbol;
  }
>()('HostRequestFailed', FAILURE_FIELDS) {}
