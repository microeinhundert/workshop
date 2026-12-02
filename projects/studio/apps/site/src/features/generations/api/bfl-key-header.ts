import { Redacted } from 'effect';

/**
 * The header that authenticates a BFL call; the only place the redacted key is unwrapped.
 */
export const keyHeader = (key: Redacted.Redacted) => {
  return {
    'x-key': Redacted.value(key),
  };
};
