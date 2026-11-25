import { Console, Effect } from 'effect';
import { Argument, Command } from 'effect/cli';

import { validateSkill } from '#src/skill-validation.ts';
import { validationFailed } from '#src/validation-failed.ts';

/**
 * Validates a standalone skill and all guides reachable from its entrypoint.
 */
export const validateSkillCommand = Command.make(
  'validate-skill',
  {
    directory: Argument.Directory('skill', {
      mustExist: true,
    }),
  },
  Effect.fnUntraced(function* ({ directory }) {
    yield* validateSkill(directory).pipe(
      Effect.catchTag('PlatformError', (cause) => {
        return Effect.fail(validationFailed(`Could not validate skill: ${cause.message}`));
      }),
    );
    yield* Console.log('Skill reference graph is valid');
  }),
).pipe(Command.withDescription('Validate skill metadata, local file/section links and guide reachability'));
