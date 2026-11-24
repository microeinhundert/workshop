import { Array } from 'effect';

import { isLiveMember } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { memberImage, type ViewerImage } from '#src/features/results/model/viewer-image.ts';

/**
 * The images a group's page shows: its members that were not deleted, in the order they were made, captioned by the
 * group's prompt.
 */
export const groupImages = (group: typeof GroupStateSchema.Type): readonly ViewerImage[] => {
  return Array.map(Array.filter(group.items, isLiveMember), (item) => {
    return memberImage(item, group.promptDetails.text);
  });
};
