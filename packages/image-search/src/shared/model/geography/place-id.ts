import { Schema } from 'effect';

/**
 * The places a search offers as shortcuts: the German cities and regions of the Snapshot Finder's start and the
 * European holiday destinations, by the id its address carries them under.
 */
export const PlaceIdSchema = Schema.Literals(['amsterdam', 'algarve', 'bavarian-alps', 'berlin', 'canary-islands', 'croatian-coast', 'greek-islands', 'hamburg', 'lake-garda', 'mainz', 'mallorca', 'munich', 'north-sea', 'paris', 'wiesbaden']);

/**
 * A place a search offers as a shortcut, as {@link PlaceIdSchema} decodes it.
 */
export type PlaceId = typeof PlaceIdSchema.Type;
