import { Context } from 'effect';

import type { R2CopyProgress } from '#src/app/r2-copy/model/r2-copy-progress.ts';
import type { R2DeletionPage, R2DeletionQuery } from '#src/app/r2-copy/model/r2-record-deletion.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port of the one-time copy of the R2 JSON records into the database: `copyPage` copies the next bounded page of the
 * bucket's records, persists the progress together with the copied rows and answers the progress; once every page is
 * copied it changes nothing and answers the finished progress. `deletePage` lists the next bounded page of bucket keys
 * after the query's cursor and answers the R2 JSON record keys among them, deleting exactly those keys when the query
 * asks to delete; image keys are never touched.
 */
export interface R2Copier {
  readonly copyPage: Operation<R2CopyProgress>;
  readonly deletePage: (query: R2DeletionQuery) => Operation<R2DeletionPage>;
}

/**
 * The R2 copy of the request's bucket and database. Request-scoped: each request provides the one bound to its own
 * bindings.
 *
 * @effect-leakable-service
 */
export class R2Copies extends Context.Service<R2Copies, R2Copier>()('@studio/site/app/r2-copy/model/r2-copy/R2Copies') {}
