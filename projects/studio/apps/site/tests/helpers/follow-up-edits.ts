import { Effect } from 'effect';

import type { WireRef } from '#tests/helpers/addresses.ts';
import { completedGeneration } from '#tests/helpers/completed-generation.ts';

/**
 * Tool arguments that start a follow-up edit of a generation.
 */
export const editArguments = (ref: WireRef, instruction = 'Extend the hair to the knees') => {
  return {
    ...ref,
    instruction,
  };
};

/**
 * Completes a generation and starts a follow-up draft from it.
 */
export const editedCompletion = Effect.gen(function* () {
  const { draft, fixture, ref } = yield* completedGeneration;
  const child = yield* fixture.tool('compose_edit', editArguments(ref));

  return {
    child,
    draft,
    fixture,
    ref,
  };
});
