import { Schema } from 'effect';

/**
 * The places a search offers as shortcuts: the German cities and regions of the Snapshot Finder's start and the
 * European holiday destinations, by the id its address carries them under. The place table is checked against this list
 * by its type, so an id without a place, and a place without an id, do not compile.
 */
export const PlaceIdSchema = Schema.Literals(['algarve', 'amsterdam', 'bavarian-alps', 'berlin', 'canary-islands', 'croatian-coast', 'greek-islands', 'hamburg', 'lake-garda', 'mainz', 'mallorca', 'munich', 'north-sea', 'paris', 'wiesbaden']);

/**
 * A place a search offers as a shortcut, as {@link PlaceIdSchema} decodes it.
 */
export type PlaceId = typeof PlaceIdSchema.Type;
