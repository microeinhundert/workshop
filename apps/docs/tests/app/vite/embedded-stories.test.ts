import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { storyIds } from '@microeinhundert/storybook/stories';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Duration, Effect, FileSystem, Option, Path } from 'effect';

import { checkEmbeddedStories } from '#src/app/vite/embedded-stories.ts';
import { siteLocation } from '#src/app/vite/site-location.ts';
import type { StoryId } from '#src/shared/model/embedded-story.ts';
import { decodeSitePart, SITE_PART_FILE } from '#src/shared/model/site-part.ts';
import { storyId } from '#tests/helpers/story-id.ts';

/**
 * How long a case may take that has Storybook list the repository's stories: longer than the list's own
 * deadline, whose failure says more.
 */
const INDEX_TIMEOUT = Duration.toMillis(Duration.minutes(3));

/**
 * A folder of prerendered pages, removed with the case: one without a story, and one below it that shows each of the
 * given ones.
 */
const pagesShowing = Effect.fn('pagesShowing')(function* (ids: readonly StoryId[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  const figures = Array.map(ids, (id) => {
    return `<figure data-story="${id}"></figure>`;
  });

  yield* fileSystem.makeDirectory(path.join(folder, 'docs'));
  yield* fileSystem.writeFileString(path.join(folder, 'index.html'), '<p>No story</p>');
  yield* fileSystem.writeFileString(path.join(folder, 'docs', 'index.html'), Array.join(figures, '\n'));

  return folder;
});

// The live clock, so that the deadline of Storybook's list runs out.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('The stories in the pages of a site', (it) => {
  it.effect(
    'passes a story a workspace of the repository has, and fails for one that none has, naming the page and the story',
    () => {
      return Effect.gen(function* () {
        const known = yield* storyIds;
        const first = Option.getOrThrow(Array.head(known));
        const passing = yield* pagesShowing([first]);
        const failing = yield* pagesShowing([first, storyId('no-such-part--main')]);

        yield* checkEmbeddedStories(passing, Effect.succeed(known));

        const failure = yield* checkEmbeddedStories(failing, Effect.succeed(known)).pipe(Effect.flip);

        assert.strictEqual(failure._tag, 'StoryNotFound');
        assert.include(failure.message, 'docs/index.html shows the story no-such-part--main, which no workspace has');
        assert.notInclude(failure.message, first);
      });
    },
    INDEX_TIMEOUT,
  );

  it.effect('asks for no list of the stories where no page shows one', () => {
    return Effect.gen(function* () {
      const folder = yield* pagesShowing([]);

      yield* checkEmbeddedStories(folder, Effect.die('asked for the stories'));
    });
  });

  it.effect('loads the stories from the path the Storybook declares as a part of the site', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* workspaceRoot(import.meta.dirname);
      const part = yield* Effect.flatMap(fileSystem.readFileString(path.join(root, 'apps', 'storybook', SITE_PART_FILE)), decodeSitePart);

      const { storybookBase } = siteLocation('/work/repo/projects/alpha/apps/docs', '/fixture-base/');

      assert.strictEqual(storybookBase, `/fixture-base/${part.path}/`);
    });
  });
});
