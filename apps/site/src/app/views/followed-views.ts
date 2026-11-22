import { Effect, Stream } from 'effect';

import { StudioService } from '#src/app/lib/studio-service.ts';
import { linkGroup, linkPoll } from '#src/app/views/view-links.ts';
import { Viewer } from '#src/app/views/viewer.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * Follows one generation's progress for the viewer while it generates, as the generations module streams it, each
 * outcome linked on the viewer's origin.
 */
export const followGeneration = (ref: GenerationRef) => {
  return Stream.unwrap(
    Effect.gen(function* () {
      const studio = yield* StudioService;
      const viewer = yield* Viewer;

      return Stream.map(studio.generationProgress(ref), (outcome) => {
        return linkPoll(outcome, viewer.origin);
      });
    }),
  );
};

/**
 * Follows a group's progress for the viewer while its members generate, as the generations module streams it,
 * each state linked on the viewer's origin.
 */
export const followGroup = (ref: GenerationRef) => {
  return Stream.unwrap(
    Effect.gen(function* () {
      const studio = yield* StudioService;
      const viewer = yield* Viewer;

      return Stream.map(studio.groupProgress(ref), (group) => {
        return linkGroup(group, viewer.origin);
      });
    }),
  );
};
