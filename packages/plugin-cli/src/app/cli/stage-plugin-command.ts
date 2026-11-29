import { Console, Effect } from 'effect';
import { Argument, Command } from 'effect/cli';

import { stagePlugin } from '#src/features/plugin/lib/plugin-staging.ts';

/**
 * Copies the plugin deliverable to a new folder and prints what it copied.
 */
export const stagePluginCommand = Command.make(
  'stage',
  {
    directory: Argument.Directory('plugin', {
      mustExist: true,
    }),
    out: Argument.String('out'),
  },
  Effect.fnUntraced(function* ({ directory, out }) {
    const staged = yield* stagePlugin(directory, out);
    yield* Effect.forEach(
      staged,
      (file) => {
        return Console.log(file);
      },
      {
        concurrency: 1,
        discard: true,
      },
    );
  }),
).pipe(Command.withDescription('Copy the plugin manifests and skills, without workspace tooling or file metadata, to an empty folder'));
