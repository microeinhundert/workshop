import { ToolFailed } from '@microeinhundert/effect-kit';
import { picturePage, publishArtifact, webPicture } from '@microeinhundert/pull-request-artifacts';
import { Array, Console, Effect, FileSystem, Option, Order, Path } from 'effect';

import { misnamedFiles, type ScreenshotPair, screenshotPairs } from '#src/features/screenshots/model/screenshots.ts';
import { repositoryOf } from '#src/shared/api/origin-repository.ts';

/**
 * The files of a folder that holds screenshots and nothing else. Fails with `ToolFailed` where it does not.
 */
const screenshotFiles = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const files = yield* fileSystem.readDirectory(folder);
  const misnamed = misnamedFiles(files);

  if (Array.isReadonlyArrayNonEmpty(misnamed) || Array.isReadonlyArrayEmpty(files)) {
    return yield* ToolFailed.make({
      message: `${folder} must hold screenshots named before-<what>.png and after-<what>.png, and nothing else.`,
      output: Array.join(misnamed, '\n'),
    });
  }

  return Array.sort(files, Order.String);
});

/**
 * A side of a pair under its caption, without a picture where the pair has no file of it.
 */
const figureOf = Effect.fnUntraced(function* (caption: string, folder: string, file: Option.Option<string>) {
  const path = yield* Path.Path;

  const picture = yield* Effect.transposeOption(
    Option.map(file, (name) => {
      return webPicture(path.join(folder, name));
    }),
  );

  return {
    caption,
    picture,
  };
});

/**
 * The page of a pair of screenshots of a folder.
 */
const pageOf = Effect.fnUntraced(function* (folder: string, { after, before, subject }: ScreenshotPair) {
  const figures = yield* Effect.all([figureOf('Before', folder, before), figureOf('After', folder, after)], {
    concurrency: 2,
  });

  return picturePage(subject, [
    {
      figures,
      heading: subject,
    },
  ]);
});

/**
 * Publishes the screenshots of a folder to the "Artifacts" tab of a pull request of the working copy's repository,
 * each one before beside the one after it, and prints the name of each page once GitHub has it.
 */
export const publishScreenshots = Effect.fn('publishScreenshots')(function* (root: string, pullRequest: number, folder: string) {
  const files = yield* screenshotFiles(folder);
  const repository = yield* repositoryOf(root);

  yield* Effect.forEach(
    screenshotPairs(files),
    Effect.fnUntraced(function* (pair) {
      const html = yield* pageOf(folder, pair);
      const name = `screenshots-${pair.subject}`;

      yield* publishArtifact(
        {
          name,
          pullRequest,
          repository,
        },
        html,
      );

      yield* Console.log(`${name}: published`);
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );
});
