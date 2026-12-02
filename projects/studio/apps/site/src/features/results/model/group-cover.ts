import { Array, pipe } from 'effect';

import { previewUrl } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';

/**
 * The most images a group's cover lays side by side: four, two across and two down.
 */
const MAX_COVER_IMAGES = 4;

/**
 * The previews a group's cover shows: its newest finished images, as many as the cover lays out, none while no image
 * is ready.
 */
export const groupCoverImages = (group: Pick<typeof GroupStateSchema.Type, 'items'>): readonly string[] => {
  return pipe(group.items, Array.map(previewUrl), Array.getSomes, Array.reverse, Array.take(MAX_COVER_IMAGES));
};
