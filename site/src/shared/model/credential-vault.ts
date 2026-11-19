import { Context, type Option, type Redacted } from 'effect';

import type { Operation } from '@/shared/model/operation';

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
export class Credentials extends Context.Service<Credentials, CredentialVault>()('flux-person-compose-studio/shared/model/credential-vault/Credentials') {}
