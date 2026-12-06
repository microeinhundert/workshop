import { Schema } from 'effect';

/**
 * The id the ChatGPT host gave a file the draft card uploaded to it.
 */
export const HostFileIdSchema = Schema.NonEmptyString.pipe(Schema.brand('HostFileId'));

/**
 * The id the ChatGPT host gave a file the draft card uploaded to it.
 */
export type HostFileId = typeof HostFileIdSchema.Type;
