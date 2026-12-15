import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { ConnectionKeyValidation } from '#src/features/connections/ui/connection-key-form/connection-key-form-state.ts';

/**
 * What happens in the key form: the key was typed, redacted as it leaves the input, or the form was submitted.
 */
export const ConnectionKeyFormMessage = UiSchema.TaggedEnum({
  SubmittedForm: {},
  UpdatedKey: {
    key: Schema.Redacted(Schema.String),
  },
});

/**
 * What the key form tells the page: a valid key was submitted, redacted.
 */
export const ConnectionKeyFormEvents = UiSchema.TaggedEnum({
  Submitted: {
    key: Schema.Redacted(Schema.String),
  },
});

/**
 * Props of {@link ConnectionKeyForm}: whether the page changes anything, which locks the form, whether it verifies a
 * key, which labels the button, whether a key is saved, and the server's rejection of the last key it was sent.
 */
export const ConnectionKeyFormProps = Schema.Struct({
  busy: Schema.Boolean,
  connected: Schema.Boolean,
  rejection: Schema.Option(Schema.String),
  verifying: Schema.Boolean,
});

/**
 * What the key form holds: the validation state of its key, which is redacted, so no part of it is saved or hydrated.
 */
export const ConnectionKeyFormModel = Schema.Struct({
  form: ConnectionKeyValidation.State,
});
