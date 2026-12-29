import { LookupTable } from '@microeinhundert/effect-kit';
import { outcomeOf, type RouteOutcome } from '@microeinhundert/effect-router';
import { ArtistName } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Function, Match, Option, Predicate, Record, Schema, SchemaTransformation } from 'effect';

import { SaidName } from '#src/features/announcement/model/spoken-name.ts';
import type { TransportMove } from '#src/features/playback/model/stage-control.ts';
import { CommandFailure } from '#src/pages/launcher-page/launcher-failures.ts';
import { EMPTY_FIELDS, namesIn, type OpeningFields, trimmedName } from '#src/pages/launcher-page/opening-fields.ts';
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
 * What the page sends to play, pause or seek: a moment only where the Show is to go to one.
 */
export const TransportForm = Schema.Struct({
  isPlaying: FormBoolean,
  seconds: Schema.optionalKey(FormNumber),
});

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
 * A name in a form, which counts without the white space round it, as in its field.
 */
const formName = <Name extends string>(name: Schema.Codec<Name, string>) => {
  return Schema.String.pipe(
    Schema.decodeTo(
      name,
      SchemaTransformation.transform({
        decode: trimmedName,
        encode: Function.identity<string>,
      }),
    ),
  );
};

/**
 * What the page sends to start the Show: whether the Opening plays before it, and who it announces, where the person
 * said so. How a name is said comes only with the name.
 */
export const ShowForm = Schema.Struct({
  artist: Schema.optionalKey(formName(ArtistName)),
  hasOpening: FormBoolean,
  sayAs: Schema.optionalKey(formName(SaidName)),
}).check(
  Schema.makeFilter(
    ({ artist, sayAs }) => {
      return Predicate.isUndefined(sayAs) || Predicate.isNotUndefined(artist);
    },
    {
      expected: 'an artist whose name is said so',
    },
  ),
);

/**
 * What the page sends to choose whether the Opening plays.
 */
export const OpeningForm = Schema.Struct({
  isPlayed: FormBoolean,
});

/**
 * The fields of the form that chooses whether the Opening plays.
 */
type OpeningChoiceFields = (typeof OpeningForm)['Encoded'];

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
export const transportForm = ({ isPlaying, seconds }: TransportMove): CommandForm => {
  const fields = Record.getSomes({
    isPlaying: Option.some(`${isPlaying}`),
    seconds: Option.map(Option.fromUndefinedOr(seconds), String),
  });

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
 * The form that starts the Show from its beginning. Without the Opening nobody is announced, so it names nobody then.
 */
export const showForm = (typed: OpeningFields, hasOpening: boolean): CommandForm => {
  const fields = Record.getSomes({
    ...namesIn(hasOpening ? typed : EMPTY_FIELDS),
    hasOpening: Option.some(`${hasOpening}`),
  });

  return {
    fields,
    path: '/show/start',
  };
};

/**
 * The form that chooses whether the Opening plays.
 */
export const openingForm = (isPlayed: boolean): CommandForm => {
  const fields: OpeningChoiceFields = {
    isPlayed: `${isPlayed}`,
  };

  return {
    fields,
    path: '/opening/choice',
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
 * begin the Show with what stands in the fields, to play or pause it where the timeline stands, or to close the page
 * about reports.
 */
interface CommandWork {
  readonly answer: (areSent: boolean) => void;
  readonly begin: () => void;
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
  begin: ({ begin }) => {
    begin();
  },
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
  rewind: sending(
    transportForm({
      isPlaying: false,
      seconds: 0,
    }),
  ),
  skip: sending(emptyForm('/show/skip-opening')),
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
 * What the page says of a command that was refused or not answered, what happened and what to do, in two lines of about
 * one length, so that it stands beside the buttons of the narrowest window in no more than two. Without an answer
 * nobody knows whether the Stage did it, so the words are right either way. What the button of the notice can be
 * refused with has room in the panel of the notice, in the Launcher's own face: each of its lines stays one line there,
 * as wide as the lines it takes the place of and the versions under them leave it.
 */
export const refusalWords = (failure: (typeof CommandFailure)['Encoded']): readonly string[] => {
  return Match.valueTags(failure, {
    ChoiceNotKept: Function.constant(CHOICE_NOT_KEPT),
    LauncherNotMoved: Function.constant(['The Launcher couldn’t move itself.', 'Drag it to Applications, and open it there.']),
    LauncherNotReplaced: Function.constant(['The new Launcher can’t open now.', 'It tries again at the next start.']),
    LauncherPlaceTaken: Function.constant(['Another Perihelion is already in Applications.', 'Quit to open it, or delete it and try again.']),
    OpeningNotKept: Function.constant(['Your choice holds, but could not be saved.', 'Look whether this computer has room left.']),
    StageCommandRefused: Function.constant(['That didn’t work. Try again,', 'or close the Stage and start it again.']),
    StageCommandUnanswered: Function.constant(['The Stage didn’t answer. If nothing changes,', 'try again, or close the Stage and start it again.']),
    StageNotInstalled: Function.constant(['The Stage is no longer on this computer.', 'Close the Launcher and open it again to download it.']),
  });
};
