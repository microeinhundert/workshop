import { Array } from 'effect';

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
 * The shortcut an id names.
 */
export const placeOf = (id: PlaceId): Place => {
  return {
    ...PLACE_TABLE.get(id),
    id,
  };
};

/**
 * The shortcuts, in the order a search offers them.
 */
export const PLACES: readonly Place[] = Array.map(PlaceIdSchema.literals, placeOf);
