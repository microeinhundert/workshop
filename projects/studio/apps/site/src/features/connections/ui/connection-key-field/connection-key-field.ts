import { Html } from '@effect/ui/html';
import { FORM_FIELD_CONTROL, FormField, FormFieldIdSchema } from '@microeinhundert/studio-ui/shared/ui/form-field/form-field.ts';
import { Redacted } from 'effect';

import type { ConnectionKeyFieldState } from '#src/features/connections/ui/connection-key-form/connection-key-form-state.ts';

/**
 * The key field's input, which the key form focuses once a submit found its key invalid.
 */
export const KEY_INPUT = Html.ref('ConnectionKeyField.input', 'input');

/**
 * Props of {@link ConnectionKeyField}: the key as typed, what the field shows of it, and whether it is locked, as a
 * change is in flight.
 */
export interface ConnectionKeyFieldProps {
  readonly busy: boolean;
  readonly key: Redacted.Redacted;
  readonly state: ConnectionKeyFieldState;
}

/**
 * Options of {@link ConnectionKeyField}.
 */
export interface ConnectionKeyFieldOptions<Msg> {
  /**
   * The message it sends for the key as typed, redacted.
   */
  readonly onEnter: (key: Redacted.Redacted) => Msg;
  /**
   * The props of the field.
   */
  readonly props: ConnectionKeyFieldProps;
}

/**
 * The labelled password field for a BFL API key (`#key`), named `key` for the form's post, with a note on how the key
 * is kept; it is locked while `busy`, shows `state` and marks itself invalid with its error. Every keystroke goes up
 * as a message that carries the key redacted.
 */
export const ConnectionKeyField = <Msg>(h: Html.H<Msg>, options: ConnectionKeyFieldOptions<Msg>) => {
  const { busy, key, state } = options.props;

  return FormField(h, {
    control: (parts) => {
      return parts
        .control(h.input)
        .ref(KEY_INPUT)
        .attrs({
          autocomplete: 'off',
          name: 'key',
          placeholder: 'Paste your BFL API key',
          spellcheck: 'false',
          type: 'password',
        })
        .class(FORM_FIELD_CONTROL)
        .value(Redacted.value(key))
        .on('input', ({ value }) => {
          return options.onEnter(Redacted.make(value));
        });
    },
    props: {
      ...state,
      description: 'Encrypted on the server. Never shared in your conversation.',
      disabled: busy,
      id: FormFieldIdSchema.make('key'),
      label: 'API key',
    },
  });
};
