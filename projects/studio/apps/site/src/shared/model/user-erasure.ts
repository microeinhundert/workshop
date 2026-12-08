import { Context, type DateTime } from 'effect';

import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port that erases everything the signed-in user has stored, in three steps that each succeed when repeated.
 */
export interface UserErasure {
  /**
   * Deletes every object under the user's storage prefix (uploads, results and all previews).
   */
  readonly eraseFiles: Operation<void>;
  /**
   * Deletes every other record of the user in one atomic batch: generations, preview dimensions, favorites and groups
   * with them, the snapshot choices and collections, and the saved key.
   */
  readonly eraseRecords: Operation<void>;
  /**
   * Deletes every draft unless the user has work that may still be paid for or recorded, so no submission can start
   * afterwards; answers whether the user has no draft left.
   */
  readonly fence: (since: DateTime.Utc) => Operation<boolean>;
}

/**
 * The signed-in user's erasure. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Erasure extends Context.Service<Erasure, UserErasure>()('@microeinhundert/studio-site/shared/model/user-erasure/Erasure') {}
