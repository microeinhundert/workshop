import { Context, type DateTime } from 'effect';

import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port that erases everything the signed-in user has stored, in two steps that each succeed when repeated.
 */
export interface UserErasure {
  /**
   * Deletes every object under the user's storage prefix (uploads, results and all previews).
   */
  readonly eraseFiles: Operation<void>;
  /**
   * Deletes every record of the user in one atomic batch (drafts, generations, preview dimensions, favorites and groups
   * with them, the snapshot choices and collections, and the saved key), each statement only while the user has no work
   * that started since the given time and may still be paid for or recorded. When there is such work, nothing is deleted.
   */
  readonly eraseRecords: (since: DateTime.Utc) => Operation<void>;
  /**
   * Answers whether the user has work that started since the given time and may still be paid for or recorded: a
   * generation or group that was not deleted, or a draft claimed by a request that has no generation record yet.
   */
  readonly hasRecentWork: (since: DateTime.Utc) => Operation<boolean>;
}

/**
 * The signed-in user's erasure. Request-scoped: each request provides the one bound to its own user, so use cases
 * resolve it per call instead of capturing it when they are built.
 *
 * @effect-leakable-service
 */
export class Erasure extends Context.Service<Erasure, UserErasure>()('@microeinhundert/studio-site/shared/model/user-erasure/Erasure') {}
