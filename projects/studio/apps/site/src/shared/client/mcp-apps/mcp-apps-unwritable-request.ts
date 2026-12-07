import type { Schema } from 'effect';

import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';

/**
 * What the user is told when the widget could not write the arguments of a tool it calls.
 */
const REQUEST_UNWRITABLE = 'The Studio could not save this. Try again.';

/**
 * Fails a call of a tool whose arguments could not be written, such as a save of the draft card or a poll of a
 * generation, before the widget sends it to the host.
 */
export const requestUnwritable = (cause: Schema.SchemaError) => {
  return HostRequestFailed.make({
    cause,
    message: REQUEST_UNWRITABLE,
  });
};
