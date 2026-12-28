import { Function, Option } from 'effect';
import { useState } from 'react';

import { type CommandForm, openingForm, showForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { EMPTY_FIELDS, faultyField, type FieldName, type OpeningFields } from '#src/pages/launcher-page/opening-fields.ts';
import type { CommandSender } from '#src/pages/launcher-page/use-command.ts';
import { type FieldRefs, useFieldFocus } from '#src/pages/launcher-page/use-screen-focus.ts';

/**
 * What the page before a Show asks, as the person fills it in.
 */
export interface OpeningControl {
  /**
   * Starts the Show, or takes the person to the first field that is wrong.
   */
  readonly begin: () => void;
  /**
   * Turns the Opening on or off.
   */
  readonly choose: (isPlayed: boolean) => void;
  readonly fieldRefs: FieldRefs;
  readonly fields: OpeningFields;
  readonly fill: (name: FieldName, value: string) => void;
  readonly isChecked: boolean;
  readonly isOpeningPlayed: boolean;
  /**
   * Whether the Show was started and the Stage has not told of it yet.
   */
  readonly isStarting: boolean;
  /**
   * What to say of a choice that could not be saved.
   */
  readonly refusal: CommandSender['refusal'];
}

/**
 * What the page sends its commands with: those to the Stage, and the choice of the Opening beside them, so that one
 * never waits for the other.
 */
interface OpeningSenders {
  readonly choice: CommandSender;
  readonly commands: CommandSender;
  /**
   * Whether the Stage waits at the beginning of its Show, where the page asks.
   */
  readonly isAsked: boolean;
}

/**
 * Keeps whether the Opening plays: what the person has just chosen, until the Launcher says the same, and otherwise
 * what the Launcher says.
 */
const useOpeningChoice = (isPlayed: boolean, { isBusy, send }: CommandSender) => {
  const [asked, setAsked] = useState(Option.none<boolean>);

  // React renders again at once, before it shows anything of this render.
  if (!isBusy && Option.contains(asked, isPlayed)) {
    setAsked(Option.none());
  }

  return {
    choose: (isAsked: boolean) => {
      setAsked(Option.some(isAsked));
      void send(openingForm(isAsked));
    },
    isOpeningPlayed: Option.getOrElse(asked, Function.constant(isPlayed)),
  };
};

/**
 * Keeps what the person has typed, for one Show after the other, and takes the keyboard to what is wrong with it.
 */
const useOpeningFields = () => {
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [faulty, setFaulty] = useState(Option.none<FieldName>);
  const fieldRefs = useFieldFocus(faulty);

  return {
    fieldRefs,
    fields,
    fill: (name: FieldName, value: string) => {
      setFields((current) => {
        return {
          ...current,
          [name]: value,
        };
      });
    },
    isChecked: Option.isSome(faulty),
    setFaulty,
  };
};

/**
 * Starts the Show once. The Stage takes the command before it tells what it does, and one more in between would start
 * the Show anew, so none is sent until the page has left its question or the start has failed.
 */
const useStart = ({ commands: { isBusy, refusal, send }, isAsked }: Pick<OpeningSenders, 'commands' | 'isAsked'>) => {
  const [isStarting, setIsStarting] = useState(false);
  const isFailed = !isBusy && Option.isSome(refusal);

  // React renders again at once, before it shows anything of this render.
  if (isStarting && (isFailed || !isAsked)) {
    setIsStarting(false);
  }

  return {
    isStarting,
    start: (form: CommandForm) => {
      // Enter comes here too, which no button holds back.
      if (!isBusy && !isStarting) {
        setIsStarting(true);
        void send(form);
      }
    },
  };
};

/**
 * Keeps what the page before a Show asks, and starts the Show with it. Without the Opening nobody is announced, so
 * nothing that stands in the fields holds the Show up.
 */
export const useOpeningQuestion = (isPlayed: boolean, senders: OpeningSenders): OpeningControl => {
  const { choice } = senders;
  const { choose, isOpeningPlayed } = useOpeningChoice(isPlayed, choice);
  const { fieldRefs, fields, fill, isChecked, setFaulty } = useOpeningFields();
  const { isStarting, start } = useStart(senders);

  return {
    begin: () => {
      const faulty = isOpeningPlayed ? faultyField(fields) : Option.none<FieldName>();

      setFaulty(faulty);

      if (Option.isNone(faulty)) {
        start(showForm(fields, isOpeningPlayed));
      }
    },
    choose,
    fieldRefs,
    fields,
    fill,
    isChecked,
    isOpeningPlayed,
    isStarting,
    refusal: choice.refusal,
  };
};
