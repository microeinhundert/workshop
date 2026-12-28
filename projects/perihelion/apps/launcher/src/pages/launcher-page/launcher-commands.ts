import { LookupTable } from '@microeinhundert/effect-kit';
import { outcomeOf, type RouteOutcome } from '@microeinhundert/effect-router';
import { Function, Match, Schema, SchemaTransformation } from 'effect';

import type { Transport } from '#src/features/playback/model/stage-control.ts';
import { CommandFailure } from '#src/pages/launcher-page/launcher-failures.ts';
import { CHOICE_NOT_KEPT } from '#src/pages/launcher-page/reports-words.ts';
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
 * The form that closes the Stage.
 */
export const STOP_FORM = emptyForm('/stage/stop');

/**
 * What a button of a screen asks the page to do: to send a form to the Launcher, to answer whether reports are sent, to
 * play or pause the Show where the timeline stands, or to close the page about reports.
 */
interface CommandWork {
  readonly answer: (areSent: boolean) => void;
  readonly close: () => void;
  readonly send: (form: CommandForm) => void;
  readonly turn: () => void;
}

/**
 * What a button asks for, done with what the page offers.
 */
type ButtonWork = (work: CommandWork) => void;

/**
 * Answers whether reports are sent.
 */
const answering = (areSent: boolean): ButtonWork => {
  return ({ answer }) => {
    answer(areSent);
  };
};

/**
 * Sends this form.
 */
const sending = (form: CommandForm): ButtonWork => {
  return ({ send }) => {
    send(form);
  };
};

/**
 * Plays or pauses the Show.
 */
const turning: ButtonWork = ({ turn }) => {
  turn();
};

/**
 * What each button does.
 */
const BUTTON_WORKS = LookupTable.make<ScreenCommand, ButtonWork>({
  agree: answering(true),
  close: ({ close }) => {
    close();
  },
  decline: answering(false),
  flash: sending(flashWarningForm(false)),
  move: sending(emptyForm('/launcher/move')),
  pause: turning,
  play: turning,
  restart: sending(emptyForm('/launcher/restart')),
  retry: sending(emptyForm('/install/retry')),
  soften: sending(flashWarningForm(true)),
  start: sending(emptyForm('/stage/start')),
  stop: sending(STOP_FORM),
});

/**
 * Does what a button of a screen asks for.
 */
export const doCommand = (work: CommandWork) => {
  return (command: ScreenCommand): void => {
    BUTTON_WORKS.get(command)(work);
  };
};

/**
 * What the page says of a command that was refused, what happened and what to do, in two lines of about one length, so
 * that it stands beside the buttons of the narrowest window in no more than two. What the button of the notice can be
 * refused with has room in the panel of the notice, in the Launcher's own face: each of its lines stays one line there,
 * as wide as the lines it takes the place of and the versions under them leave it.
 */
export const refusalWords = (failure: (typeof CommandFailure)['Encoded']): readonly string[] => {
  return Match.valueTags(failure, {
    ChoiceNotKept: Function.constant(CHOICE_NOT_KEPT),
    LauncherNotMoved: Function.constant(['The Launcher couldn’t move itself.', 'Drag it to Applications, and open it there.']),
    LauncherNotReplaced: Function.constant(['The new Launcher can’t open now.', 'It tries again at the next start.']),
    LauncherPlaceTaken: Function.constant(['Another Perihelion is already in Applications.', 'Quit to open it, or delete it and try again.']),
    StageCommandRefused: Function.constant(['That didn’t work. Try again,', 'or close the Stage and start it again.']),
    StageNotInstalled: Function.constant(['The Stage is no longer on this computer.', 'Close the Launcher and open it again to download it.']),
  });
};
