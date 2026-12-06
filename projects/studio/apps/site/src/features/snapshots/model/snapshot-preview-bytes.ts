import { ByteSize } from 'effect';

/**
 * Largest encoded size of all the previews one `snapshot_inspect` call returns together, before base64 expansion.
 */
export const MAX_SNAPSHOT_PREVIEW_BYTES = ByteSize.toNumberUnsafe(ByteSize.mebibytes(2));
