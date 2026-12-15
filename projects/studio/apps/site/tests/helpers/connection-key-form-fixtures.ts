import { HtmlLocator } from '@effect/ui/html/testing';
import { Option } from 'effect';

import type { ConnectionKeyFormProps } from '#src/features/connections/ui/connection-key-form/connection-key-form-messages.ts';

/**
 * The props of a key form for a page without a saved key, nothing in flight and no rejected key.
 */
export const IDLE_FORM: typeof ConnectionKeyFormProps.Type = {
  busy: false,
  connected: false,
  rejection: Option.none(),
  verifying: false,
};

/**
 * The key form's field, found by its label.
 */
export const KEY_FIELD = HtmlLocator.label('API key');
