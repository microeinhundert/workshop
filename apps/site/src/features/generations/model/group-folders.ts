import { Array } from 'effect';

import { listingCount } from '#src/features/generations/model/listing-display.ts';
import { GenerationCardSchema, type GroupCardSchema, type ListingPage } from '#src/features/generations/model/listing-views.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';

/**
 * The groups a page of the groups listing shows, in the order of the page.
 */
export const pageGroups = (page: ListingPage): readonly (typeof GroupCardSchema.Type)[] => {
  return Array.filter(page.generations, GenerationCardSchema.guards.group);
};

/**
 * How many groups a page of the groups listing shows, and whether older ones follow on another page.
 */
export const groupsCount = (page: ListingPage) => {
  return listingCount(page, countedNoun(pageGroups(page).length, 'group'));
};

/**
 * What the groups page shows while it lists none.
 */
export const EMPTY_GROUPS_COPY = {
  note: 'Ask for several at once.',
  text: 'When you ask for several images of one composition in ChatGPT, they are collected in a group here.',
  title: 'No groups yet',
};
