import { Validation } from '@effect/ui';
import { fieldValidationProps } from '@effect/ui-kit';
import { Option, Predicate, Redacted, Schema } from 'effect';

import { ConnectionKeySchema } from '#src/features/connections/model/connection-request.ts';
import { INVALID_KEY_NOTICE } from '#src/features/connections/model/connection-view.ts';

/**
 * The key form's validation: one field, the key, redacted, which must satisfy {@link ConnectionKeySchema}, the schema
 * the server's form decode checks. It shows its result once a submit was tried.
 */
export const ConnectionKeyValidation = Validation.make({
  key: {
    required: INVALID_KEY_NOTICE,
    rules: [Validation.Rule.fromSchema(Schema.Redacted(ConnectionKeySchema), INVALID_KEY_NOTICE)],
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
 * What the key field shows: whether it is invalid (`undefined` while it is not judged yet), whether it holds a key,
 * and the error it shows while invalid, if it has one.
 */
export interface ConnectionKeyFieldState {
  readonly error?: string;
  readonly filled: boolean;
  readonly invalid?: boolean;
}

/**
 * What the key field shows: its own result once it shows one, else the server's rejection while nothing was typed
 * since the form was last submitted.
 */
export const keyFieldState = (form: typeof ConnectionKeyValidation.State.Type, rejection: Option.Option<string>): ConnectionKeyFieldState => {
  const field = ConnectionKeyValidation.validate(form).fields.key;

  const { filled, invalid } = fieldValidationProps(field);

  if (Predicate.isTagged(field, 'Invalid')) {
    return {
      error: field.errors[0],
      filled,
      invalid: true,
    };
  }

  if (Option.isSome(rejection) && form.edited.length === 0) {
    return {
      error: rejection.value,
      filled: false,
      invalid: true,
    };
  }

  if (Predicate.isUndefined(invalid)) {
    return {
      filled,
    };
  }

  return {
    filled,
    invalid,
  };
};
