import { Array, Filter, pipe, Result } from 'effect';

import { isLiveMember } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { memberImage, type ViewerImage } from '#src/features/results/model/viewer-image.ts';

/**
 * The images a group's page shows: its members that were not deleted, newest first like the library, so the images
 * an addition submits join at the head of the grid.
 */
export const groupImages = (group: typeof GroupStateSchema.Type): readonly ViewerImage[] => {
  return pipe(
    group.items,
    Array.filterMap((member) => {
      return pipe(member, Filter.fromPredicate(isLiveMember), Result.map(memberImage));
    }),
    Array.reverse,
  );
};
