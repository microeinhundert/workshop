import { Duration } from 'effect';

/**
 * How long the server waits for the storage to remove the image of one generation: its original, the listing and
 * deleting of its previews and the D1 row of its preview dimensions, together (`R2Results.remove`). Only that removal
 * is bounded: the tombstone and its announcement are saved and published before it and are never cut by this timer.
 * A group deletion gives each member this bound, with `MEMBER_DELETION_CONCURRENCY` members at a time.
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
