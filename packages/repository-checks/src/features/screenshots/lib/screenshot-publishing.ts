import { ToolFailed } from '@microeinhundert/effect-kit';
import { Array, Console, Effect, FileSystem, Option, Order, Path } from 'effect';

import { publishArtifact } from '#src/features/screenshots/api/pull-request-artifacts.ts';
import { webPicture } from '#src/features/screenshots/api/web-picture.ts';
import { misnamedFiles, pairPage, type ScreenshotPair, screenshotPairs } from '#src/features/screenshots/model/screenshots.ts';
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
 * The page of a pair of screenshots of a folder.
 */
const pageOf = Effect.fnUntraced(function* (folder: string, { after, before, subject }: ScreenshotPair) {
  const path = yield* Path.Path;

  /**
   * The picture of one side, none where the pair has no file of it.
   */
  const pictureOf = (file: Option.Option<string>) => {
    return Effect.transposeOption(
      Option.map(file, (name) => {
        return webPicture(path.join(folder, name));
      }),
    );
  };

  const pictures = yield* Effect.all(
    {
      after: pictureOf(after),
      before: pictureOf(before),
    },
    {
      concurrency: 2,
    },
  );

  return pairPage({
    ...pictures,
    subject,
  });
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

      yield* publishArtifact(repository, pullRequest, {
        html,
        name,
      });

      yield* Console.log(`${name}: published`);
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );
});
