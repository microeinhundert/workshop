import { Schema } from 'effect';

import { FAILURE_FIELDS } from '#src/shared/model/failure-fields.ts';

/**
 * Something the widget asked of the host that shows it did not succeed: the host refused or failed a tool call, a
 * file upload or a widget state, or the tool it called failed. The message says why, in words the user is shown, and
 * `retryable` marks a failure of the host itself, which the same request may not meet again; a tool's own refusal
 * stays one however often it is asked.
 */
export class HostRequestFailed extends Schema.TaggedError<
  HostRequestFailed,
  {
    readonly brand: unique symbol;
  }
>()('HostRequestFailed', {
  ...FAILURE_FIELDS,
  retryable: Schema.optionalKey(Schema.Boolean),
}) {}
