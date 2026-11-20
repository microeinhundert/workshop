import { Context, type Redacted } from 'effect';

import type { Operation } from '@/shared/model/operation';

/**
 * Port that checks a BFL API key with the provider before it is saved.
 */
export interface KeyVerifier {
  readonly verify: (key: Redacted.Redacted) => Operation<void>;
}

/**
 * The image provider's key check, which confirms a key works before the connection saves it.
 */
export class KeyVerification extends Context.Service<KeyVerification, KeyVerifier>()('flux-person-compose-studio/features/connections/model/key-verification/KeyVerification') {}
