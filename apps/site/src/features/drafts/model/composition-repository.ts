import { Context, type DateTime, type Option } from 'effect';

import type { Composition } from '#src/features/drafts/model/composition.ts';
import type { SubmissionClaim } from '#src/features/drafts/model/submission-claim.ts';
import type { DraftId, RequestId } from '#src/shared/model/identifiers.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port that stores the signed-in user's drafts: reads, lists and saves them, claims one for the individual generation
 * submitted from it and marks one as submitted by its generation group.
 */
export interface CompositionRepository {
  readonly claimSubmission: (id: DraftId, claim: SubmissionClaim, now: DateTime.Utc) => Operation<void>;
  readonly get: (id: DraftId) => Operation<Option.Option<Composition>>;
  readonly has: (id: DraftId) => Operation<boolean>;
  readonly list: Operation<readonly Composition[]>;
  readonly markSubmitted: (id: DraftId, requestId: RequestId, now: DateTime.Utc) => Operation<void>;
  readonly save: (value: Composition) => Operation<void>;
}

/**
 * The signed-in user's draft repository. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Compositions extends Context.Service<Compositions, CompositionRepository>()('@studio/site/features/drafts/model/composition-repository/Compositions') {}
