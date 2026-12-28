import { Array, Effect, FileSystem, Path } from 'effect';

import { StoryNotFound } from '#src/app/vite/embedded-story-failures.ts';
import { missingStory, shownStories, type StoryId } from '#src/shared/model/embedded-story.ts';

/**
 * A page and the ids of the stories it shows.
 */
interface PageStories {
  readonly ids: readonly StoryId[];
  readonly page: string;
}

/**
 * The prerendered pages below a folder that show a story, each by its file.
 */
const pagesWithStories = Effect.fn('pagesWithStories')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const files = yield* fileSystem.glob('**/*.html', {
    root: folder,
  });

  const pages = yield* Effect.forEach(
    files,
    Effect.fnUntraced(function* (page: string) {
      const html = yield* fileSystem.readFileString(path.join(folder, page));

      const found: PageStories = {
        ids: shownStories(html),
        page,
      };

      return found;
    }),
    {
      concurrency: 8,
    },
  );

  return Array.filter(pages, ({ ids }) => {
    return Array.isReadonlyArrayNonEmpty(ids);
  });
});

/**
 * Fails where a prerendered page below the folder shows a story that is none of the known ones, naming every one. It
 * reads the pages as built, so a story in an included file or on a landing page counts too; what the known ones are is
 * asked only where a page shows any, since that takes some seconds.
 */
export const checkEmbeddedStories = Effect.fn('checkEmbeddedStories')(function* <Failure, Requirements>(folder: string, storyIds: Effect.Effect<readonly StoryId[], Failure, Requirements>) {
  const pages = yield* pagesWithStories(folder);

  if (Array.isReadonlyArrayEmpty(pages)) {
    return;
  }

  const known = yield* storyIds;

  const problems = Array.flatMap(pages, ({ ids, page }) => {
    return Array.map(Array.difference(ids, known), (id) => {
      return missingStory(page, id, known);
    });
  });

  if (Array.isReadonlyArrayNonEmpty(problems)) {
    return yield* StoryNotFound.make({
      message: `${Array.join(problems, '\n')}\nThe id of a story is the end of its address in the Storybook (\`?path=/story/<id>\`).`,
    });
  }
});
