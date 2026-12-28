import { assert } from '@effect/vitest';
import { MutableRef, pipe, Predicate } from 'effect';

import { type CommandForm, doCommand } from '#src/pages/launcher-page/launcher-commands.ts';
import type { ScreenCommand } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * What a button asks of the page: to send a form, to keep an answer, to close the page about reports, to begin the
 * Show with what stands in the fields, or to turn it from playing to paused or back.
 */
export type Asked = 'begun' | 'closed' | 'turned' | boolean | CommandForm;

/**
 * Everything a button with the command asks of the page, in its order.
 */
export const askedBy = (command: ScreenCommand): readonly Asked[] => {
  const asked = MutableRef.make<readonly Asked[]>([]);

  /**
   * Notes what is asked, after what was asked before.
   */
  const ask = (what: Asked) => {
    MutableRef.update(asked, (before) => {
      return [...before, what];
    });
  };

  doCommand({
    answer: ask,
    begin: () => {
      ask('begun');
    },
    close: () => {
      ask('closed');
    },
    send: ask,
    turn: () => {
      ask('turned');
    },
  })(command);

  return MutableRef.get(asked);
};

/**
 * Whether a button asks for something that is no form, or for nothing.
 */
const isWithoutForm = pipe(Predicate.isUndefined, Predicate.or(Predicate.isString), Predicate.or(Predicate.isBoolean));

/**
 * The form a button with the command sends.
 */
export const formOf = (command: ScreenCommand): CommandForm => {
  const [form] = askedBy(command);

  if (isWithoutForm(form)) {
    return assert.fail(`"${command}" sends no form`);
  }

  return form;
};
