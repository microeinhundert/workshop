import type { Handle } from 'remix/component';

import styles from '@/features/connections/ui/connection-key-field.module.css';

/**
 * Props of {@link ConnectionKeyField}: whether the field is locked while a change is in flight.
 */
interface ConnectionKeyFieldProps {
  readonly disabled: boolean;
}

/**
 * The labelled password field for a BFL API key, with a note on how the key is kept.
 */
export const ConnectionKeyField = (handle: Handle<ConnectionKeyFieldProps>) => {
  return () => {
    return (
      <>
        <label class={styles.label} for="key">
          API key
        </label>
        <input
          aria-describedby="key-help"
          autocomplete="off"
          class={styles.input}
          disabled={handle.props.disabled}
          id="key"
          maxlength={4096}
          minlength={8}
          name="key"
          placeholder="Paste your BFL API key"
          required
          spellcheck="false"
          type="password"
        />
        <p class={styles.help} id="key-help">
          Encrypted on the server. Never shared in your conversation.
        </p>
      </>
    );
  };
};
