import { LookupTable } from '@studio/effect-kit';
import { Array, type Option } from 'effect';

import type { PlaceDefinition } from '#src/shared/model/geography/place-definition.ts';
import { type PlaceId, PlaceIdSchema } from '#src/shared/model/geography/place-id.ts';
import { PLACE_TABLE } from '#src/shared/model/geography/place-table.ts';

/**
 * A place a search offers as a shortcut: its id with what the table holds of it.
 */
export interface Place extends PlaceDefinition {
  readonly id: PlaceId;
}

/**
 * The ids of the shortcuts in the order a search offers them, and tries their names in a text: Germany first, then the
 * European holiday destinations.
 */
export const PLACE_ORDER = PlaceIdSchema.literals;

/**
 * The shortcuts, in the order a search offers them.
 */
export const PLACES: readonly Place[] = Array.map(PLACE_ORDER, (id) => {
  return {
    ...LookupTable.get(PLACE_TABLE, id),
    id,
  };
});

/**
 * The shortcut an id names.
 */
export const placeOf = (id: PlaceId): Option.Option<Place> => {
  return Array.findFirst(PLACES, (place) => {
    return place.id === id;
  });
};
