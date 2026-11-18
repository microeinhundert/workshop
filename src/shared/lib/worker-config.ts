import { Config, Schema } from 'effect';

/**
 * A hex-encoded AES key: 32 digits for AES-128 or 64 digits for AES-256.
 */
const ENCRYPTION_KEY_PATTERN = /^(?:[\da-f]{32}|[\da-f]{64})$/iu;

/**
 * The credential encryption key in its configured form, a hex string of an AES-128 or AES-256 key.
 */
const EncryptionKeySchema = Schema.String.check(Schema.isPattern(ENCRYPTION_KEY_PATTERN));

/**
 * The Worker secret that seals stored provider credentials, read as a redacted value so it never reaches a log.
 * Each request provides `ConfigProvider.fromUnknown` over its own Worker bindings, so the key is read per request.
 * An absent key is `None`, which credential storage reports when it is used; a malformed key fails with a
 * `ConfigError`, whose message names the setting but not its value.
 */
export const credentialEncryptionKey = Config.option(Config.schema(Schema.Redacted(EncryptionKeySchema), 'CREDENTIAL_ENCRYPTION_KEY'));
