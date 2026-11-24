import { Array, Option, String } from 'effect';

import { GenerationCardSchema, type GroupCardSchema, type ListingPageSchema } from '#src/features/generations/model/listing-views.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';

/**
 * What a listing's count adds while older entries follow on another page.
 */
export const MORE_BELOW = ' · more below';

/**
 * The groups a page of the groups listing shows, in the order of the page.
 */
export const pageGroups = (page: typeof ListingPageSchema.Type): readonly (typeof GroupCardSchema.Type)[] => {
  return Array.filter(page.generations, GenerationCardSchema.guards.group);
};

/**
 * How many groups a page of the groups listing shows, and whether older ones follow on another page.
 */
export const groupsCount = (page: typeof ListingPageSchema.Type) => {
  const count = countedNoun(pageGroups(page).length, 'group');

  if (Option.isNone(page.nextCursor)) {
    return count;
  }

  return String.concat(count, MORE_BELOW);
};

/**
 * What the groups page shows while it lists none.
 */
export const EMPTY_GROUPS_COPY = {
  note: 'Ask for several at once.',
  text: 'When you ask for several images of one composition in ChatGPT, they are collected in a group here.',
  title: 'No groups yet',
};
