import { Brand } from 'effect';

/**
 * The ID of something that has a place on a map: a group, a block, or what hangs on one.
 */
export type PlaceId = Brand.Branded<string, 'PlaceId'>;

/**
 * Makes a text the ID of something that has a place on a map.
 */
export const placeId = Brand.nominal<PlaceId>();
