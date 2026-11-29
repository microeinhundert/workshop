import { Locator } from '@effect/ui/testing';
import { Redacted } from 'effect';

import { ConnectionPageMessage } from '#src/features/connections/pages/connection-page/connection-page-messages.ts';

/**
 * The connection page's key form.
 */
export const KEY_FORM = Locator.attr('id', 'connection-form');

/**
 * The message the key form sends with the given key. The key field has no input handler, since only the form's submit
 * reads it, so a test sends the submitted key the way the form does.
 */
export const submitted = (key: string) => {
  return ConnectionPageMessage.SubmittedKey({
    key: Redacted.make(key),
  });
};
