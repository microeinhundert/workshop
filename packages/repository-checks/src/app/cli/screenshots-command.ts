import { answering } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';
import { Argument, Command } from 'effect/cli';

import { publishScreenshots } from '#src/features/screenshots/lib/screenshot-publishing.ts';

/**
 * What `screenshots` is given.
 */
interface ScreenshotsInput {
  readonly folder: string;
  readonly pullRequest: number;
}

/**
 * `screenshots`: shows the screenshots of a folder in the "Artifacts" tab of a pull request, before beside after.
 */
export const screenshotsCommand = Command.make(
  'screenshots',
  {
    folder: Argument.Directory('folder', {
      mustExist: true,
    }).pipe(Argument.withDescription('A folder that holds only before-<what>.png and after-<what>.png')),
    pullRequest: Argument.Int('pull-request').pipe(Argument.withDescription('The number of the pull request')),
  },
  Effect.fn('screenshotsCommand')(function* ({ folder, pullRequest }: ScreenshotsInput) {
    yield* publishScreenshots('.', pullRequest, folder);
  }, answering),
).pipe(Command.withDescription('Show the screenshots of a folder in the "Artifacts" tab of a pull request, each one before beside the one after it'));
