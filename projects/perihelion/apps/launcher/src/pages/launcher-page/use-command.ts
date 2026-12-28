import { Function, Option } from 'effect';
import { useState } from 'react';
import { useFetcher } from 'react-router';

import { type CommandForm, type CommandOutcome, refusalWords, STOP_FORM } from '#src/pages/launcher-page/launcher-commands.ts';

/**
 * Sends the commands of one place of the page.
 */
export interface CommandSender {
  /**
   * Whether the last command of the page is still under way, wherever it was sent from.
   */
  readonly isBusy: boolean;
  /**
   * What to say of the last command, a sentence each, where it was sent from here and refused.
   */
  readonly refusal: Option.Option<readonly string[]>;
  /**
   * Sends a command, and settles once it was answered or the next one took its place.
   */
  readonly send: (form: CommandForm) => Promise<void>;
}

/**
 * The commands of the page, one at a time.
 */
interface Commands {
  /**
   * Sends commands from the place with this key. A refusal is said only while the page still has the place that the
   * command was sent from, such as its screen: anywhere else it is of no use.
   */
  readonly from: (place: string) => CommandSender;
  /**
   * Whether the last command asks the Stage to close, and was not refused.
   */
  readonly isStopAsked: boolean;
}

/**
 * A command that was sent: the path it went to, and the key of the place it was sent from.
 */
interface SentCommand extends Pick<CommandForm, 'path'> {
  readonly place: string;
}

/**
 * Whether the last command was sent from this place.
 */
const isSentFrom = (place: string, sent: Option.Option<SentCommand>): boolean => {
  return Option.exists(sent, (command) => {
    return command.place === place;
  });
};

/**
 * Whether the last command asks the Stage to close.
 */
const isStopSent = Option.exists<SentCommand>(({ path }) => {
  return path === STOP_FORM.path;
});

/**
 * Sends commands to the Launcher's routes, and says what became of the last one where it was sent from.
 */
export const useCommand = (): Commands => {
  const { data, state, submit } = useFetcher<CommandOutcome>();
  const [sent, setSent] = useState(Option.none<SentCommand>());
  const isBusy = state !== 'idle';
  const refusal = !isBusy && data?.kind === 'failed' ? Option.some(refusalWords(data.failure)) : Option.none<readonly string[]>();

  return {
    from: (place) => {
      return {
        isBusy,
        refusal: Option.filter(refusal, Function.constant(isSentFrom(place, sent))),
        send: ({ fields, path }) => {
          setSent(
            Option.some({
              path,
              place,
            }),
          );

          return submit(fields, {
            action: path,
            method: 'post',
          });
        },
      };
    },
    isStopAsked: isStopSent(sent) && Option.isNone(refusal),
  };
};
