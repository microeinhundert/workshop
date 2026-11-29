import { Effect, Schema } from 'effect';
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http';

import { BflScript } from '#src/features/bfl/lib/bfl-script.ts';
import { BflBehaviourSchema } from '#src/features/bfl/model/bfl-behaviour.ts';

/**
 * Path of the stand-in's control route that selects the fake BFL's behaviour. The Worker cannot reach it: its
 * redirected requests only arrive at BFL's and the chat files' paths.
 */
export const BFL_BEHAVIOUR_PATH = '/control/bfl-behaviour';

/**
 * The body of a behaviour selection.
 */
export const BflBehaviourSelectionSchema = Schema.Struct({
  behaviour: BflBehaviourSchema,
});

/**
 * Reads the behaviour selection from the body of a request.
 */
const behaviourSelection = HttpServerRequest.schemaBodyJson(BflBehaviourSelectionSchema);

/**
 * Selects the behaviour the request names for every generation submitted from now on.
 */
const selectBehaviour = Effect.gen(function* () {
  const bflScript = yield* BflScript;
  const { behaviour } = yield* behaviourSelection;

  yield* bflScript.select(behaviour);

  return HttpServerResponse.empty({
    status: 204,
  });
}).pipe(
  Effect.orElseSucceed(() => {
    return HttpServerResponse.empty({
      status: 400,
    });
  }),
);

/**
 * The stand-in's control route for the seeding, which runs in another process: a scenario builder selects the
 * behaviour the generations it submits get.
 */
export const bflScriptRoutes = HttpRouter.add('PUT', BFL_BEHAVIOUR_PATH, selectBehaviour);
