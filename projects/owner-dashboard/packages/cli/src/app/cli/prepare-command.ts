import { Console, Effect, Path } from 'effect';
import { Command } from 'effect/cli';

import { trialFlag } from '#src/app/cli/trial-flag.ts';
import { preparedUpload } from '#src/features/upload/lib/prepared-upload.ts';

/**
 * The page, from the folder of this module.
 */
const PAGE_FOLDER = '../../../../../apps/page';

/**
 * The repository, from the folder of the page.
 */
const REPOSITORY_FOLDER = '../../../..';

/**
 * Prepares the upload of the page this command line belongs to, and prints it.
 */
const prepare = Effect.fn('prepare')(function* ({ trial }: { readonly trial: boolean }) {
  const path = yield* Path.Path;
  const page = path.resolve(import.meta.dirname, PAGE_FOLDER);

  const text = yield* preparedUpload({
    isTrial: trial,
    page,
    repository: path.resolve(page, REPOSITORY_FOLDER),
  });

  yield* Console.log(text);
});

/**
 * `prepare`: everything before the upload itself, which only a signed-in Claude session can do.
 */
export const prepareCommand = Command.make(
  'prepare',
  {
    trial: trialFlag,
  },
  prepare,
).pipe(Command.withDescription('Check and build the page, and print what a Claude session uploads: the address, the label of the version, and each file with its served path and its SHA-256'));
