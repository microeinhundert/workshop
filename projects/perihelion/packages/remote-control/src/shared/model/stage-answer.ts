import { Schema } from 'effect';

/**
 * What the stage answers to a command that programs lights which can flash the room (`setShow`, `setFixtures`,
 * `setStrobes`, `setPixelLines`, `setColourPresets`): whether it plays them as asked.
 */
export const StageAnswer = Schema.Struct({
  isFlickerLimited: Schema.Boolean.annotate({
    description: 'Whether the limit on flicker leaves out a flash of what the Stage is asked for now, looked ahead over five seconds. The command is taken either way: the Stage plays at most 3 flashes of the room in any second and 5 in any 5.',
  }),
});

/**
 * What the stage answers to a command that programs lights.
 */
export type StageAnswer = typeof StageAnswer.Type;
