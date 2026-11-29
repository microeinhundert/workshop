import { Console, Effect } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import { validateSkill } from '#src/features/skill/lib/skill-validation.ts';

/**
 * Validates a standalone skill and all guides reachable from its entrypoint.
 */
export const validateSkillCommand = Command.make(
  'validate-skill',
  {
    directory: Argument.Directory('skill', {
      mustExist: true,
    }),
    stageCatalog: Flag.Boolean('stage-catalog').pipe(Flag.withDescription('Require the skill to defer to compose_stage_catalog instead of listing its stages'), Flag.withDefault(false)),
  },
  Effect.fnUntraced(function* ({ directory, stageCatalog }) {
    yield* validateSkill(directory, stageCatalog);
    yield* Console.log('Skill reference graph is valid');
  }),
).pipe(Command.withDescription('Validate skill metadata, local file/section links and guide reachability'));
