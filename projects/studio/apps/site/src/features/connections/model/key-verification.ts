import { Context, type Redacted } from 'effect';

import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port that checks a BFL API key with the provider before it is saved.
 */
export interface KeyVerifier {
  readonly verify: (key: Redacted.Redacted) => Operation<void>;
}

/**
 * The image provider's key check, which confirms a key works before the connection saves it.
 */
export class KeyVerification extends Context.Service<KeyVerification, KeyVerifier>()('@microeinhundert/studio-site/features/connections/model/key-verification/KeyVerification') {}
