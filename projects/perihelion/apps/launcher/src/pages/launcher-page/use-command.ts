import { Option } from 'effect';
import { useFetcher } from 'react-router';

import { type CommandForm, commandForm, type CommandOutcome, refusalText } from '#src/pages/launcher-page/launcher-commands.ts';

/**
 * Sends the commands of a screen, one at a time.
 */
export interface CommandSender {
  /**
   * Whether the last command is still under way.
   */
  readonly isBusy: boolean;
  /**
   * Whether that command closes the Stage.
   */
  readonly isClosing: boolean;
  /**
   * What to say of the last command, where it was refused.
   */
  readonly refusal: Option.Option<string>;
  /**
   * Sends a command, and settles once it was answered or the next one took its place.
   */
  readonly send: (form: CommandForm) => Promise<void>;
}

/**
 * Sends commands to the Launcher's routes, and says what became of the last one.
 */
export const useCommand = (): CommandSender => {
  const { data, formAction, state, submit } = useFetcher<CommandOutcome>();
  const isBusy = state !== 'idle';

  return {
    isBusy,
    isClosing: isBusy && formAction === commandForm('stop').path,
    refusal: !isBusy && data?.kind === 'failed' ? Option.some(refusalText(data.failure)) : Option.none(),
    send: ({ fields, path }) => {
      return submit(fields, {
        action: path,
        method: 'post',
      });
    },
  };
};
