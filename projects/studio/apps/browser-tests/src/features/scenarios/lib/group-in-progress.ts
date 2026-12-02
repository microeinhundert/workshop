import { Effect } from 'effect';

import type { ScenarioStudio } from '#src/features/scenarios/model/scenario-studio.ts';

/**
 * Request id of the seeded generation group.
 */
const GROUP_REQUEST = 'group-request';

/**
 * A connected key and one generation group of the given size, submitted to a BFL that accepts its members and
 * leaves them pending.
 */
export const groupInProgress = Effect.fnUntraced(function* (studio: ScenarioStudio, size: number) {
  yield* studio.selectBflBehaviour('pending');
  const { ref } = yield* studio.prepared;

  yield* studio.tool('compose_generate_group', {
    count: size,
    draftId: ref.draftId,
    requestId: GROUP_REQUEST,
  });
}, Effect.orDie);
