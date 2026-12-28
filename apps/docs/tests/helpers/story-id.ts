import { Brand } from 'effect';

import type { StoryId } from '#src/shared/model/embedded-story.ts';

/**
 * A text as the id of a story.
 */
export const storyId = Brand.nominal<StoryId>();
