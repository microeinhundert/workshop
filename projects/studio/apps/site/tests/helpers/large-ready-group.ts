import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import type { WireArguments } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Array, Effect, MutableRef } from 'effect';

import type { WireRef } from '#tests/helpers/addresses.ts';
import { type Studio, studio, type StudioOptions } from '#tests/helpers/studio-fixture.ts';

/**
 * A square of RGB noise: its previews are large for their size, and it is cheap enough to render for every member of a
 * large group.
 */
const NOISY_SQUARE = png({
  height: 700,
  noise: true,
  width: 700,
});

/**
 * How many members the large group holds.
 */
export const LARGE_GROUP = 15;

/**
 * How many members one group call submits or polls.
 */
const GROUP_STEP = 3;

/**
 * Submits the large group through the group tool, a step of members at a time.
 */
const submittedGroup = (fixture: Studio, args: WireArguments) => {
  return Effect.forEach(
    Array.range(1, LARGE_GROUP / GROUP_STEP),
    () => {
      return fixture.tool('compose_generate_group', args);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * Polls the members of the group to ready, a step at a time.
 */
const polledGroup = (fixture: Studio, groupRef: WireRef) => {
  return Effect.forEach(
    Array.range(0, LARGE_GROUP / GROUP_STEP - 1),
    (step) => {
      return fixture.tool('compose_poll_group', {
        ...groupRef,
        pollCursor: step * GROUP_STEP,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * A group of noisy photos, of which every member is ready: each preview of it is large, so the group's previews
 * together outgrow the budget of one tool result.
 */
export const largeReadyGroup = Effect.fnUntraced(function* (options: StudioOptions = {}) {
  const fixture = yield* studio({
    ...options,
    result: NOISY_SQUARE,
  });

  const { ref } = yield* fixture.prepared;

  const groupRef = {
    draftId: ref.draftId,
    requestId: 'large-group',
  };

  yield* submittedGroup(fixture, {
    ...groupRef,
    count: LARGE_GROUP,
  });

  MutableRef.set(fixture.state.ready, true);
  yield* polledGroup(fixture, groupRef);

  return {
    fixture,
    groupRef,
  };
});
