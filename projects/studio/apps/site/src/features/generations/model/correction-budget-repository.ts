import { Context } from 'effect';

import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * One automatic correction about to be submitted: its own request and the requested output whose budget it spends.
 */
export interface CorrectionAttempt {
  readonly ref: GenerationRef;
  readonly root: GenerationRef;
}

/**
 * Port that keeps the signed-in user's verification budgets: reserving an attempt takes one of the root's
 * `MAX_VERIFICATION_RETRIES` slots in one atomic step, answering whether the attempt holds one. An attempt that
 * already holds its slot keeps it, so a repeated submission of one request spends a single slot. Releasing gives back
 * the slot of an attempt that was refused before anything was submitted for it.
 */
export interface CorrectionBudgetRepository {
  readonly release: (ref: GenerationRef) => Operation<void>;
  readonly reserve: (attempt: CorrectionAttempt) => Operation<boolean>;
}

/**
 * The signed-in user's verification budgets. Request-scoped: each request provides the one bound to its own user, so
 * use cases resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class CorrectionBudgets extends Context.Service<CorrectionBudgets, CorrectionBudgetRepository>()('@microeinhundert/studio-site/features/generations/model/correction-budget-repository/CorrectionBudgets') {}
