import { Function, Option, Struct } from 'effect';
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
   * What to say of the last command, a sentence each, where it was refused or not answered.
   */
  readonly refusal: Option.Option<readonly string[]>;
  /**
   * Sends a command, which is under way from the page's next render on, so that no word of the last one stands beside
   * it. Settles once it was answered or the next one took its place.
   */
  readonly send: (form: CommandForm) => Promise<void>;
}

/**
 * A command that was sent: the path it went to, what the page showed then, and whether that has changed since.
 */
interface SentCommand extends Pick<CommandForm, 'path'> {
  readonly isLeft: boolean;
  readonly place: string;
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
 * Keeps which command was sent last, and whether the page has shown another place since.
 */
const useSentCommand = (place: string) => {
  const [sent, setSent] = useState(Option.none<SentCommand>);

  const isLeaving = Option.exists(sent, (command) => {
    return !command.isLeft && command.place !== place;
  });

  // React renders again at once, before it shows anything of this render.
  if (isLeaving) {
    setSent(
      Option.map(
        Struct.assign({
          isLeft: true,
        }),
      ),
    );
  }

  return {
    note: ({ path }: CommandForm) => {
      setSent(
        Option.some({
          isLeft: false,
          path,
          place,
        }),
      );
    },
    sent,
  };
};

/**
 * Sends commands to the Launcher's routes, and says what became of the last one. A refusal is said only until the page
 * shows another place than the one the command was sent from: by then the Stage has said itself what it does.
 */
export const useCommand = (place: string): CommandSender => {
  const { data, isBusy, post } = usePost();
  const { note, sent } = useSentCommand(place);

  const isFromHere = Option.exists(sent, ({ isLeft }) => {
    return !isLeft;
  });

  const isStop = Option.exists(sent, ({ path }) => {
    return path === STOP_FORM.path;
  });

  const refusal = !isBusy && data?.kind === 'failed' ? Option.some(refusalWords(data.failure)) : Option.none<readonly string[]>();

  return {
    isBusy,
    isStopAsked: isStop && Option.isNone(refusal),
    refusal: Option.filter(refusal, Function.constant(isFromHere)),
    send: (form) => {
      note(form);

      return post(form);
    },
  };
};
