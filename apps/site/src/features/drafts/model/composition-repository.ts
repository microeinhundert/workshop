import { Context, type DateTime, type Option } from 'effect';

import type { Composition } from '#src/features/drafts/model/composition.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port that stores the signed-in user's drafts: reads, lists, saves and marks them as submitted.
 */
export interface CompositionRepository {
  readonly get: (id: string) => Operation<Option.Option<Composition>>;
  readonly has: (id: string) => Operation<boolean>;
  readonly list: Operation<readonly Composition[]>;
  readonly markSubmitted: (id: string, requestId: string, now: DateTime.Utc) => Operation<void>;
  readonly save: (value: Composition) => Operation<void>;
}

/**
 * The signed-in user's draft repository. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Compositions extends Context.Service<Compositions, CompositionRepository>()('@studio/site/features/drafts/model/composition-repository/Compositions') {}
