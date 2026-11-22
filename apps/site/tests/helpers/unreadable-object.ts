import { Effect, flow } from 'effect';

import type { ObjectBody } from '#src/shared/api/object-bucket.ts';

/**
 * A read of an object's body that fails, as one does when the R2 connection drops mid-read.
 */
const failingRead = flow(() => {
  return Effect.die('The R2 connection was reset');
}, Effect.runPromise);

/**
 * An object the bucket answers a read with but whose body cannot be read.
 */
export const UNREADABLE_OBJECT: ObjectBody = {
  arrayBuffer: failingRead,
  body: null,
  etag: 'unreadable',
  size: 0,
  text: failingRead,
};
