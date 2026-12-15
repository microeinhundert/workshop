import { Duration } from 'effect';

/**
 * How long the server waits for the storage to remove the image of one generation. Only that removal is bounded: the
 * tombstone and its announcement are saved and published before it and are never cut by this timer.
 */
export const DELETION_TIMEOUT = Duration.seconds(30);

/**
 * The time one deletion is given beyond the removal's own limit: the writes around it (the tombstone, its
 * announcement, the settling of the group) and the transfer of the request.
 */
const DELETION_MARGIN = Duration.seconds(15);

/**
 * How long a client waits for one image to be deleted: longer than the server's removal may take, so the server's own
 * failure answers first and the client counts an image as failed only when no answer came.
 */
export const CLIENT_DELETION_TIMEOUT = Duration.sum(DELETION_TIMEOUT, DELETION_MARGIN);
