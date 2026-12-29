import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { lookFiles, lookReview, unshownFiles } from '#src/shared/model/look-review.ts';
import { StoryIdSchema } from '#src/shared/model/story-id.ts';

/**
 * A story of a screen, which shows most files of the application.
 */
const SCREEN = {
  distance: 4,
  storyId: StoryIdSchema.make('screens-start--ready'),
  title: 'App/Screens/Start',
};

/**
 * Four files of an application: the text of a screen, a button on
 * that screen, a stylesheet nothing uses and a module nothing uses.
 */
const REACHED = [
  {
    file: 'app/src/screen-text.ts',
    stories: [SCREEN],
  },
  {
    file: 'app/src/button.tsx',
    stories: [
      {
        distance: 1,
        storyId: StoryIdSchema.make('parts-button--main'),
        title: 'App/Parts/Button',
      },
      {
        distance: 1,
        storyId: StoryIdSchema.make('parts-button--main:tells-of-a-press'),
        title: 'App/Parts/Button',
      },
      SCREEN,
    ],
  },
  {
    file: 'app/src/unused.css',
    stories: [],
  },
  {
    file: 'app/src/unused.ts',
    stories: [],
  },
];

describe('A review of a look', () => {
  describe('lookFiles', () => {
    it('leaves the source and what stories are drawn with, and nothing of a test', () => {
      const files = lookFiles(['app/src/button.tsx', 'app/.storybook/pages/colour.stories.tsx', 'app/.storybook/sheet.css', 'app/tests/fixtures/one/src/note.tsx', 'app/README.md']);

      assert.deepStrictEqual(files, ['app/src/button.tsx', 'app/.storybook/pages/colour.stories.tsx', 'app/.storybook/sheet.css']);
    });
  });

  describe('unshownFiles', () => {
    it('names what is seen and shown by no story, and not a file that may never be seen', () => {
      assert.deepStrictEqual(unshownFiles(REACHED), ['app/src/unused.css']);
    });
  });

  describe('lookReview', () => {
    it('begins with the group closest to a change, names each story once and leaves out its tests', () => {
      const { collections } = lookReview({
        reached: REACHED,
        since: 'main',
        unshown: [],
      });

      assert.deepStrictEqual(collections, [
        {
          rationale: 'Changed through button.tsx.',
          storyIds: [StoryIdSchema.make('parts-button--main')],
          title: 'App / Parts',
        },
        {
          rationale: 'Changed through screen-text.ts, button.tsx.',
          storyIds: [SCREEN.storyId],
          title: 'App / Screens',
        },
      ]);
    });

    it('counts the files it does not name', () => {
      const { collections } = lookReview({
        reached: Array.map(['a.css', 'b.css', 'c.css', 'd.css', 'e.css'], (file) => {
          return {
            file,
            stories: [SCREEN],
          };
        }),
        since: 'main',
        unshown: [],
      });

      assert.strictEqual(collections[0]?.rationale, 'Changed through a.css, b.css, c.css and 2 more.');
    });

    it('says which change no story shows', () => {
      const { description } = lookReview({
        reached: REACHED,
        since: 'main',
        unshown: ['app/src/unused.css', 'apps/window'],
      });

      assert.include(description, '**No story shows** `app/src/unused.css`, `apps/window`.');
    });
  });
});
