import { outcomeOf, type RouteOutcome } from '@microeinhundert/effect-router';
import { Function, Match, Schema, SchemaTransformation } from 'effect';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { CommandFailure } from '#src/pages/launcher-page/launcher-failures.ts';
import type { ScreenCommand } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * Turns the failures of a command into data the page reads.
 */
export const commandOutcome = outcomeOf(CommandFailure);

/**
 * What a command did, as the page reads it.
 */
export type CommandOutcome = RouteOutcome<void, (typeof CommandFailure)['Encoded']>;

/**
 * A yes or no in a form.
 */
const FormBoolean = Schema.Literals(['true', 'false']).pipe(
  Schema.decodeTo(
    Schema.Boolean,
    SchemaTransformation.transform({
      decode: (text) => {
        return text === 'true';
      },
      encode: (isTrue): 'false' | 'true' => {
        return `${isTrue}`;
      },
    }),
  ),
);

/**
 * A number in a form, in digits.
 */
const FormNumber = Schema.String.check(Schema.isStringFinite()).pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString));

/**
 * What the page sends to play, pause or seek.
 */
export const TransportForm = Schema.Struct({
  isPlaying: FormBoolean,
  seconds: FormNumber,
});

/**
 * The fields of the form that plays, pauses or seeks.
 */
type TransportFields = (typeof TransportForm)['Encoded'];

/**
 * What the page sends to answer the warning of flashing light.
 */
export const FlashWarningForm = Schema.Struct({
  areSoftened: FormBoolean,
});

/**
 * The fields of the form that answers the warning.
 */
type FlashWarningFields = (typeof FlashWarningForm)['Encoded'];

/**
 * What the page sends to choose whether reports are sent.
 */
export const ReportsForm = Schema.Struct({
  areSent: FormBoolean,
});

/**
 * The fields of the form that chooses whether reports are sent.
 */
type ReportsFields = (typeof ReportsForm)['Encoded'];

/**
 * A form the page sends: the path of its route and its fields.
 */
export interface CommandForm {
  readonly fields: { readonly [Name in string]: string };
  readonly path: string;
}

/**
 * The form that plays, pauses or seeks the Show.
 */
export const transportForm = ({ isPlaying, seconds }: Transport): CommandForm => {
  const fields: TransportFields = {
    isPlaying: `${isPlaying}`,
    seconds: `${seconds}`,
  };

  return {
    fields,
    path: '/show/transport',
  };
};

/**
 * The form that answers the warning of flashing light.
 */
const flashWarningForm = (areSoftened: boolean): CommandForm => {
  const fields: FlashWarningFields = {
    areSoftened: `${areSoftened}`,
  };

  return {
    fields,
    path: '/show/flash-warning',
  };
};

/**
 * The form that chooses whether reports are sent.
 */
export const reportsForm = (areSent: boolean): CommandForm => {
  const fields: ReportsFields = {
    areSent: `${areSent}`,
  };

  return {
    fields,
    path: '/reports/choice',
  };
};

/**
 * A form without fields.
 */
const emptyForm = (path: string): CommandForm => {
  return {
    fields: {},
    path,
  };
};

/**
 * The form a button of a screen sends.
 */
export const commandForm = (command: ScreenCommand): CommandForm => {
  return Match.value(command).pipe(
    Match.when('flash', () => {
      return flashWarningForm(false);
    }),
    Match.when('retry', () => {
      return emptyForm('/install/retry');
    }),
    Match.when('soften', () => {
      return flashWarningForm(true);
    }),
    Match.when('start', () => {
      return emptyForm('/stage/start');
    }),
    Match.when('stop', () => {
      return emptyForm('/stage/stop');
    }),
    Match.exhaustive,
  );
};

/**
 * What the page says of a command that was refused.
 */
export const refusalText = (failure: (typeof CommandFailure)['Encoded']): string => {
  return Match.valueTags(failure, {
    ChoiceNotKept: Function.constant('Your choice could not be saved. Try once more, or look whether this computer has room left.'),
    StageCommandRefused: Function.constant('That didn’t work. Try again, or close the Stage and start it again.'),
    StageNotInstalled: Function.constant('The Stage is no longer on this computer. Close the Launcher and open it again to download it.'),
  });
};
