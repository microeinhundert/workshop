import type { StoryNote, TestedStory } from '#src/shared/model/tested-story.ts';

declare module 'vitest' {
  /**
   * What a test is given.
   */
  interface TestContext {
    /**
     * The story Storybook ran in it, none where it skipped it.
     */
    readonly story?: TestedStory;
  }

  /**
   * What is noted on a test.
   */
  interface TaskMeta {
    readonly reports?: NonNullable<StoryNote['reports']>;
    readonly storyId?: NonNullable<StoryNote['storyId']>;
  }
}
