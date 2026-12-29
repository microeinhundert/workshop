import { Array, Brand, pipe, String } from 'effect';

import { groupValues } from '#src/shared/model/group-values.ts';

/**
 * The name Storybook gives a story in its addresses: `<part>--<story>`.
 */
export type StoryId = Brand.Branded<string, 'StoryId'>;

/**
 * A text as the id of a story.
 */
const storyId = Brand.nominal<StoryId>();

/**
 * The id of the story each figure of a page's HTML shows, which `Story` writes on it as `data-story`.
 */
const SHOWN_STORY = /\sdata-story="(?<id>[^"]*)"/gu;

/**
 * The ids of the stories a page shows, given its HTML, each once.
 */
export const shownStories = (html: string): readonly StoryId[] => {
  return pipe(groupValues(html, SHOWN_STORY, 'id'), Array.map(storyId), Array.dedupe);
};

/**
 * What the ids of all stories of a part start with, given one of them: `<part>--<story>`.
 */
const partOf = (id: StoryId): string => {
  return pipe(id, String.split('--'), Array.headNonEmpty, String.concat('--'));
};

/**
 * What is wrong with a story a page shows that is none of the known ones: the
 * page, the id, and the stories of the same part, one of which was probably meant.
 */
export const missingStory = (page: string, id: StoryId, known: readonly StoryId[]): string => {
  const siblings = Array.filter(known, String.startsWith(partOf(id)));

  if (Array.isReadonlyArrayEmpty(siblings)) {
    return `${page} shows the story ${id}, which no workspace has, and none has another of that part`;
  }

  return `${page} shows the story ${id}, which no workspace has; the stories of that part are ${Array.join(siblings, ', ')}`;
};

/**
 * Whether a message from a story's frame says that the story is drawn and its `play` is through. Storybook tells the
 * window its frame is in of everything it does, as the text of a JSON object. The page looks for the names in the text
 * and decodes nothing, so that no reader loads a decoder for it; no other message holds them.
 */
export const tellsOfDrawnStory = (message: string): boolean => {
  return pipe(message, String.includes('"storybook-channel"')) && pipe(message, String.includes('"storyRendered"'));
};
