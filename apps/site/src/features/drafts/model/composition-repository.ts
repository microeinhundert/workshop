import { Context, type DateTime, type Effect, type Option } from 'effect';

import type { Composition } from '#src/features/drafts/model/composition.ts';
import type { SubmissionClaim } from '#src/features/drafts/model/submission-claim.ts';
import type { DraftId, RequestId } from '#src/shared/model/identifiers.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * A change of one draft, computed from the draft as it is stored; it runs again on the newer draft when another write
 * got there first.
 */
export type DraftChange<Failure, Requirements> = (draft: Composition) => Effect.Effect<Composition, Failure, Requirements>;

/**
 * Port that stores the signed-in user's drafts: reads and lists them, adds new ones and changes stored ones, claims
 * one for the individual generation submitted from it and marks one as submitted by its generation group. A stored
 * draft is only ever changed from what it holds, so no write replaces another it has not seen.
 */
export interface CompositionRepository {
  readonly add: (value: Composition) => Operation<void>;
  readonly change: <Failure, Requirements>(id: DraftId, change: DraftChange<Failure, Requirements>) => Effect.Effect<Composition, Failure | StudioFailure, Requirements>;
  readonly claimSubmission: (id: DraftId, claim: SubmissionClaim, now: DateTime.Utc) => Operation<void>;
  readonly get: (id: DraftId) => Operation<Option.Option<Composition>>;
  readonly has: (id: DraftId) => Operation<boolean>;
  readonly list: Operation<readonly Composition[]>;
  readonly markSubmitted: (id: DraftId, requestId: RequestId, now: DateTime.Utc) => Operation<void>;
}

/**
 * The signed-in user's draft repository. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Compositions extends Context.Service<Compositions, CompositionRepository>()('@studio/site/features/drafts/model/composition-repository/Compositions') {}
