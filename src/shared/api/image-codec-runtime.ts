import { Semaphore } from 'effect';

/** One decoder/renderer per isolate keeps aggregate codec memory bounded. */
export const codecPermit = Semaphore.makeUnsafe(1);
