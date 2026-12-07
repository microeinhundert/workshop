import { Validation } from '@effect/ui';
import type { FormFieldProps } from '@microeinhundert/studio-ui/shared/ui/form-field/form-field.ts';
import { Array, Option, Predicate, Redacted, Schema } from 'effect';

import { ConnectionKeySchema } from '#src/features/connections/model/connection-request.ts';
import { INVALID_KEY_NOTICE, MISSING_KEY_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { redactedSchemaRule } from '#src/shared/client/schema-rule.ts';

/**
 * The key form's validation: one field, the key, redacted, which must satisfy {@link ConnectionKeySchema}, the schema
 * the server's form decode checks. It shows its result once a submit was tried.
 */
export const ConnectionKeyValidation = Validation.make({
  key: {
    required: MISSING_KEY_NOTICE,
    rules: [redactedSchemaRule(ConnectionKeySchema, INVALID_KEY_NOTICE)],
    value: Schema.Redacted(Schema.String),
  },
});

/**
 * The state of a key form nobody typed in: an empty key, not yet submitted.
 */
export const emptyKeyForm = () => {
  return ConnectionKeyValidation.init({
    key: Redacted.make(''),
  });
};

/**
 * What the key field shows: its own validation, and the server's rejection as its error while the field shows no
 * error of its own.
 */
export type ConnectionKeyFieldState = Pick<FormFieldProps, 'error' | 'invalid' | 'validation'>;

/**
 * Whether the server's rejection is still the field's to show: the field shows no error of its own, and nothing was
 * typed since the form was last submitted.
 */
const showsRejection = (form: typeof ConnectionKeyValidation.State.Type, validation: Validation.Field<unknown>) => {
  return !Predicate.isTagged(validation, 'Invalid') && Array.isReadonlyArrayEmpty(form.edited);
};

/**
 * What the key field shows: its own result, or the server's rejection while that is still the field's to show.
 */
export const keyFieldState = (form: typeof ConnectionKeyValidation.State.Type, rejection: Option.Option<string>): ConnectionKeyFieldState => {
  const validation = ConnectionKeyValidation.validate(form).fields.key;

  return Option.match(
    Option.filter(rejection, () => {
      return showsRejection(form, validation);
    }),
    {
      onNone: () => {
        return {
          validation,
        };
      },
      onSome: (error) => {
        return {
          error,
          invalid: true,
          validation,
        };
      },
    },
  );
};
