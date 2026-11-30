import { Array, Option, Record } from 'effect';

import type { PlaceDefinition } from '#src/shared/model/geography/place-definition.ts';
import type { PlaceId } from '#src/shared/model/geography/place-id.ts';
import { PLACE_TABLE } from '#src/shared/model/geography/place-table.ts';

/**
 * A place a search offers as a shortcut: its id with what the table holds of it.
 */
export interface Place extends PlaceDefinition {
  readonly id: PlaceId;
}

/**
 * The place table as a dictionary read by any place id.
 */
const DEFINITIONS: { readonly [Key in string]: PlaceDefinition } = PLACE_TABLE;

/**
 * The ids of the shortcuts in the order a search offers them, and tries their names in a text: Germany first, then the
 * European holiday destinations.
 */
export const PLACE_ORDER: readonly PlaceId[] = ['mainz', 'wiesbaden', 'berlin', 'hamburg', 'munich', 'north-sea', 'bavarian-alps', 'mallorca', 'canary-islands', 'lake-garda', 'croatian-coast', 'greek-islands', 'algarve', 'paris', 'amsterdam'];

/**
 * The shortcuts, in the order a search offers them.
 */
export const PLACES: readonly Place[] = Array.getSomes(
  Array.map(PLACE_ORDER, (id) => {
    return Option.map(Record.get(DEFINITIONS, id), (definition) => {
      return {
        ...definition,
        id,
      };
    });
  }),
);

/**
 * The shortcut an id names.
 */
export const placeOf = (id: PlaceId): Option.Option<Place> => {
  return Array.findFirst(PLACES, (place) => {
    return place.id === id;
  });
};
