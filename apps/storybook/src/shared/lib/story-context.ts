import type { StoryNote } from '#src/shared/model/tested-story.ts';

declare module 'vitest' {
  /**
   * What is noted on a test.
   */
  interface TaskMeta {
    readonly reports?: NonNullable<StoryNote['reports']>;
    readonly storyId?: NonNullable<StoryNote['storyId']>;
  }
}
