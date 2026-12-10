import { Schema } from 'effect';

/**
 * The places a search offers as shortcuts: the German cities and regions of the Snapshot Finder's start and the
 * European holiday destinations, by the id its address carries them under, listed in the order the finder offers them.
 * The place table is checked against this list by its type, so an id without a place, and a place without an id, do not
 * compile.
 */
export const PlaceIdSchema = Schema.Literals(['mainz', 'wiesbaden', 'berlin', 'hamburg', 'munich', 'north-sea', 'bavarian-alps', 'mallorca', 'canary-islands', 'lake-garda', 'croatian-coast', 'greek-islands', 'algarve', 'paris', 'amsterdam']);

/**
 * A place a search offers as a shortcut, as {@link PlaceIdSchema} decodes it.
 */
export type PlaceId = typeof PlaceIdSchema.Type;
