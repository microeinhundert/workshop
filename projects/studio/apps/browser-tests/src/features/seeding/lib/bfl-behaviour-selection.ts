import { Effect, String } from 'effect';
import { HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';

import { BFL_BEHAVIOUR_PATH, BflBehaviourSelectionSchema } from '#src/features/bfl/lib/bfl-script-routes.ts';
import type { BflBehaviour } from '#src/features/bfl/model/bfl-behaviour.ts';

/**
 * Writes the body of a behaviour selection into a request.
 */
const withSelection = HttpClientRequest.schemaBodyJson(BflBehaviourSelectionSchema);

/**
 * Selects how the stand-in's fake BFL treats the generations submitted from now on.
 */
export type SelectBflBehaviour = (behaviour: BflBehaviour) => Effect.Effect<void, never, HttpClient.HttpClient>;

/**
 * Selects, from the seeding process, how the stand-in's fake BFL treats the generations submitted from now on. A
 * stand-in that refuses is a defect of the seeding.
 */
export const selectBflBehaviour = (standInOrigin: string): SelectBflBehaviour => {
  const control = HttpClientRequest.put(String.concat(standInOrigin, BFL_BEHAVIOUR_PATH));

  return Effect.fn('selectBflBehaviour')(function* (behaviour: BflBehaviour) {
    const selection = yield* withSelection(control, {
      behaviour,
    });

    yield* Effect.flatMap(HttpClient.execute(selection), HttpClientResponse.filterStatusOk);
  }, Effect.orDie);
};
