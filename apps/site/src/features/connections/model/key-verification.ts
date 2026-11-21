import type { Operation } from '@studio/shared/model/operation.ts';
import { Context, type Redacted } from 'effect';

/**
 * Port that checks a BFL API key with the provider before it is saved.
 */
export interface KeyVerifier {
  readonly verify: (key: Redacted.Redacted) => Operation<void>;
}

/**
 * The image provider's key check, which confirms a key works before the connection saves it.
 */
export class KeyVerification extends Context.Service<KeyVerification, KeyVerifier>()('@studio/site/features/connections/model/key-verification/KeyVerification') {}
