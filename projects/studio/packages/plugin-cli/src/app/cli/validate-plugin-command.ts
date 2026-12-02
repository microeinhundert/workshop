import { Console, Effect } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import { validatePlugin } from '#src/features/plugin/lib/plugin-validation.ts';

/**
 * Validates a plugin root without changing its files or invoking a connected service.
 */
export const validatePluginCommand = Command.make(
  'validate',
  {
    catalogSkill: Flag.String('catalog-skill').pipe(Flag.withDescription('Skill that must defer to compose_stage_catalog instead of listing its stages'), Flag.optional),
    directory: Argument.Directory('plugin', {
      mustExist: true,
    }),
  },
  Effect.fnUntraced(function* ({ catalogSkill, directory }) {
    const identity = yield* validatePlugin(directory, catalogSkill);
    yield* Console.log(`plugin ${identity.name} ${identity.version} is valid (app ${identity.appId})`);
  }),
).pipe(Command.withDescription('Validate plugin manifests, App binding, skills and local reference links'));
