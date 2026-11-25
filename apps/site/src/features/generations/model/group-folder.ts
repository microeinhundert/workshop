import type { GroupCardSchema } from '#src/features/generations/model/listing-views.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';

/**
 * A group as the groups page lists it.
 */
type GroupCard = typeof GroupCardSchema.Type;

/**
 * Whether a group's members are still generating, so its folder shows a spinner.
 */
export const isFolderGenerating = (card: GroupCard) => {
  return card.status === 'Generating';
};

/**
 * What a group's folder label says under its title: how many of its images are ready while it generates, otherwise
 * how many images it holds.
 */
export const folderSummary = (card: GroupCard) => {
  if (isFolderGenerating(card)) {
    return `${card.counts.ready} of ${card.count} ready`;
  }

  return countedNoun(card.count, 'image');
};
