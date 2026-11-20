import { Semaphore } from 'effect';

/**
 * Permit that admits one image decoder or renderer per isolate at a time.
 * Codecs hold whole bitmaps in memory, so running them one by one keeps the aggregate within the Worker limit.
 */
export const codecPermit = Semaphore.makeUnsafe(1);
