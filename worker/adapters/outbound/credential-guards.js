import { CredentialConfigurationError } from './errors.js';

export function requireEncryptionKey(key) {
  if (!key)
    throw new CredentialConfigurationError('Credential storage needs configuration');
  return key;
}
