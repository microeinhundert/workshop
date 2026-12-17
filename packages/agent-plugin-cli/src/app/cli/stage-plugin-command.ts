import { Console, Effect } from 'effect';
import { Argument, Command } from 'effect/cli';

import { platformFlag } from '#src/app/cli/platform-flag.ts';
import { PLATFORMS } from '#src/app/platforms.ts';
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
    platform: platformFlag,
  },
  Effect.fnUntraced(function* ({ directory, out, platform }) {
    const staged = yield* stagePlugin(directory, out, {
      platform,
      platforms: PLATFORMS,
    });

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
).pipe(Command.withDescription("Copy what the plugin's platform packages, without workspace tooling or file metadata, to an empty folder"));
