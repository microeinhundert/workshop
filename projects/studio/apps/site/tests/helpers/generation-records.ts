import { DateTime, Duration } from 'effect';

import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import type { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { ListedMember } from '#src/features/generations/model/listed-member.ts';
import { DraftIdSchema, ImageIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * When every record under test was created.
 */
export const CREATED = DateTime.makeUnsafe('2026-01-01T00:00:00.000Z');

/**
 * A minute after every record under test was created: as long as a submission may stay `Submitting`.
 */
export const A_MINUTE_LATER = DateTime.add(CREATED, {
  minutes: 1,
});

/**
 * An individual generation of request `request` in draft `draft` with the given status.
 */
export const generation = (status: typeof GenerationStatusSchema.Type) => {
  return Generation.make({
    created: CREATED,
    draftId: DraftIdSchema.make('draft'),
    requestId: RequestIdSchema.make('request'),
    resolution: '2k',
    status,
  });
};

/**
 * A member of a group of request `request` in draft `draft` with the given status, as its group lists it.
 */
export const listedMember = (status: typeof GenerationStatusSchema.Type) => {
  return ListedMember.of(generation(status));
};

/**
 * An empty group `group` in draft `draft`.
 */
export const emptyGroup = () => {
  return GenerationGroup.make({
    created: CREATED,
    draftId: DraftIdSchema.make('draft'),
    requestId: RequestIdSchema.make('group'),
    resolution: '2k',
    status: 'Empty',
  });
};

/**
 * A submitting repeat `repeat` of generation `request` that joins the given group of draft `draft`.
 */
export const repeatJoining = (group: GenerationGroup) => {
  return Generation.make({
    created: CREATED,
    draftId: DraftIdSchema.make('draft'),
    groupId: group.requestId,
    origin: 'repeat',
    repeatOf: RequestIdSchema.make('request'),
    requestId: RequestIdSchema.make('repeat'),
    resolution: '2k',
    status: 'Submitting',
  });
};

/**
 * A ready generation of draft `draft` under the given request id, composed from the given prompt, created the given
 * minutes after {@link CREATED}.
 */
export const promptedGeneration = (requestId: string, prompt: string, minutes = 0) => {
  return Generation.make({
    created: DateTime.addDuration(CREATED, Duration.minutes(minutes)),
    draftId: DraftIdSchema.make('draft'),
    input: {
      answers: {},
      boxes: [],
      outfits: [],
      person: {
        id: ImageIdSchema.make('person'),
      },
      prompt,
      references: [],
      resolution: '2k',
      scene: {
        id: ImageIdSchema.make('scene'),
      },
    },
    requestId: RequestIdSchema.make(requestId),
    resolution: '2k',
    status: 'Ready',
  });
};
