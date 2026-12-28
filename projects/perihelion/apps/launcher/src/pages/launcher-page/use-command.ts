import { Function, Option } from 'effect';
import { useState } from 'react';
import { useFetcher } from 'react-router';

import { type CommandForm, type CommandOutcome, refusalWords, STOP_FORM } from '#src/pages/launcher-page/launcher-commands.ts';

/**
 * Sends the commands of the page, one at a time.
 */
export interface CommandSender {
  /**
   * Whether the last command is still under way.
   */
  readonly isBusy: boolean;
  /**
   * Whether the last command asks the Stage to close, and was not refused.
   */
  readonly isStopAsked: boolean;
  /**
   * What to say of the last command, a sentence each, where it was refused.
   */
  readonly refusal: Option.Option<readonly string[]>;
  /**
   * Sends a command, and settles once it was answered or the next one took its place.
   */
  readonly send: (form: CommandForm) => Promise<void>;
}

/**
 * A command that was sent: the path it went to, and the key of the screen it was sent from.
 */
interface SentCommand extends Pick<CommandForm, 'path'> {
  readonly screenKey: string;
}

/**
 * Posts forms, and says at once that one is under way. The fetcher alone says so a moment late, in which a second press
 * would send a command again.
 */
const usePost = () => {
  const { data, state, submit } = useFetcher<CommandOutcome>();
  const [isPosting, setIsPosting] = useState(false);

  return {
    data,
    isBusy: isPosting || state !== 'idle',
    post: ({ fields, path }: CommandForm) => {
      setIsPosting(true);

      return submit(fields, {
        action: path,
        method: 'post',
      }).finally(() => {
        setIsPosting(false);
      });
    },
  };
};

/**
 * Sends commands to the Launcher's routes, and says what became of the last one. A refusal is said only while the page
 * still has the screen, given by its key, that the command was sent from: on another one it is of no use any more.
 */
export const useCommand = (screenKey: string): CommandSender => {
  const { data, isBusy, post } = usePost();
  const [sent, setSent] = useState(Option.none<SentCommand>);
  const refusal = !isBusy && data?.kind === 'failed' ? Option.some(refusalWords(data.failure)) : Option.none<readonly string[]>();

  const isStopSent = Option.exists(sent, ({ path }) => {
    return path === STOP_FORM.path;
  });

  const isSentFromHere = Option.exists(sent, (command) => {
    return command.screenKey === screenKey;
  });

  return {
    isBusy,
    isStopAsked: isStopSent && Option.isNone(refusal),
    refusal: Option.filter(refusal, Function.constant(isSentFromHere)),
    send: (form) => {
      setSent(
        Option.some({
          path: form.path,
          screenKey,
        }),
      );

      return post(form);
    },
  };
};
