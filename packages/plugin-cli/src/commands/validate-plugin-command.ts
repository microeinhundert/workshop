import { Console, Effect } from 'effect';
import { Argument, Command } from 'effect/cli';

import { validatePlugin } from '#src/plugin-validation.ts';

/**
 * Validates a plugin root without changing its files or invoking a connected service.
 */
export const validatePluginCommand = Command.make(
  'validate',
  {
    directory: Argument.Directory('plugin', {
      mustExist: true,
    }),
  },
  Effect.fnUntraced(function* ({ directory }) {
    const identity = yield* validatePlugin(directory);
    yield* Console.log(`plugin ${identity.name} ${identity.version} is valid (app ${identity.appId})`);
  }),
).pipe(Command.withDescription('Validate plugin manifests, App binding, skills and local reference links'));
