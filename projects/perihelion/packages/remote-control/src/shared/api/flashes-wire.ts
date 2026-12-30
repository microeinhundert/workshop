import { Function, Schema, Struct } from 'effect';

import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { FlashForecast } from '#src/shared/model/flash-forecast.ts';
import { FlashesCommand } from '#src/shared/model/flashes-command.ts';
import { StageAnswer } from '#src/shared/model/stage-answer.ts';

/**
 * `FPerihelionFlashes`, the command of `SetFlashes`, each field a `TOptional`.
 */
export const WireFlashes = FlashesCommand.mapFields(
  Struct.evolve({
    areSoftened: Function.constant(deskOptional('bAreSoftened', Schema.Boolean)),
    isWarningGiven: Function.constant(deskOptional('bIsWarningGiven', Schema.Boolean)),
  }),
).pipe(
  Schema.encodeKeys({
    areSoftened: 'bAreSoftened',
    isWarningGiven: 'bIsWarningGiven',
  }),
);

/**
 * `EPerihelionFlashForecast` by the names Remote Control writes.
 */
export const WireFlashForecast = Schema.Literals(['Looking', 'NoneHeldBack', 'SomeHeldBack']).transform(FlashForecast.literals);

/**
 * `FPerihelionAnswer`, what every command answers that programs lights which can flash the room.
 */
export const WireStageAnswer = StageAnswer.mapFields(
  Struct.evolve({
    flashForecast: Function.constant(WireFlashForecast),
  }),
).pipe(
  Schema.encodeKeys({
    flashForecast: 'FlashForecast',
  }),
);
