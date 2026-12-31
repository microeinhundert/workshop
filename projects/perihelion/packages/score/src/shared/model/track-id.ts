import { ContentHash } from '@microeinhundert/perihelion-remote-control';
import { Schema } from 'effect';

/**
 * What the Stage asks for a Track by: the SHA-256 of its sound, in 64 small hexadecimal digits.
 */
export const TrackId = ContentHash.pipe(Schema.brand('TrackId'));

/**
 * What the Stage asks for a Track by.
 */
export type TrackId = typeof TrackId.Type;
