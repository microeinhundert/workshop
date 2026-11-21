import type { Operation } from '@studio/shared/model/operation.ts';
import { Context, type Option, type Redacted } from 'effect';

/**
 * Port that keeps the signed-in user's encrypted BFL API key: reports whether one is saved, reads, saves and removes it.
 */
export interface CredentialVault {
  readonly configured: Operation<boolean>;
  readonly get: Operation<Option.Option<Redacted.Redacted>>;
  readonly remove: Operation<void>;
  readonly save: (value: Redacted.Redacted) => Operation<void>;
}

/**
 * The signed-in user's credential vault. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Credentials extends Context.Service<Credentials, CredentialVault>()('@studio/site/features/connections/model/credential-vault/Credentials') {}
