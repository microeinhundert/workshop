import type { Html } from '@effect/ui/html';
import { Tuple } from 'effect';

import styles from '#src/features/connections/ui/connection-key-field/connection-key-field.module.css';

/**
 * The labelled password field for a BFL API key, named `key` for the form's post, with a note on how the key is kept;
 * it is locked while `isDisabled`, as a change is in flight. The field keeps what the person typed itself: its value
 * reaches the page only with the form's submit.
 */
export const ConnectionKeyField = <Msg>(h: Html.H<Msg>, isDisabled: boolean) => {
  return Tuple.make(
    h.label.class(styles.field).children(
      h.span.class(styles.label).children('API key'),
      h.input
        .attrs({
          'aria-describedby': 'key-help',
          autocomplete: 'off',
          maxlength: '4096',
          minlength: '8',
          name: 'key',
          placeholder: 'Paste your BFL API key',
          required: '',
          spellcheck: 'false',
          type: 'password',
        })
        .id('key')
        .class(styles.input)
        .disabled(isDisabled),
    ),
    h.p.id('key-help').class(styles.help).children('Encrypted on the server. Never shared in your conversation.'),
  );
};
