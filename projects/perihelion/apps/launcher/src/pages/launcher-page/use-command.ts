import { Array, Effect, Function, MutableRef, Option, Semaphore, Struct } from 'effect';
import { useState } from 'react';
import { useFetcher } from 'react-router';

import { type CommandForm, type CommandOutcome, refusalWords, STOP_FORM } from '#src/pages/launcher-page/launcher-commands.ts';
import { crashOnRejection } from '#src/shared/lib/crash-on-rejection.ts';
import { useMutableRef } from '#src/shared/lib/use-mutable-ref.ts';

/**
 * Sends the commands of one place of the page.
 */
export interface CommandSender {
  /**
   * Whether the last command of the page is still under way, wherever it was sent from.
   */
  readonly isBusy: boolean;
  /**
   * What to say of the last command, a sentence each, where it was sent from here and refused or not answered.
   */
  readonly refusal: Option.Option<readonly string[]>;
  /**
   * Sends a command once the last one of the page was answered. It is under way from the page's next render on, so that
   * no word of the last one stands beside it. Settles once it was answered.
   */
  readonly send: (form: CommandForm) => Promise<void>;
}

/**
 * The commands of the page, one at a time.
 */
interface Commands {
  /**
   * Sends commands from the place with this key, one of those the page has.
   */
  readonly from: (place: string) => CommandSender;
  /**
   * Whether the last command asks the Stage to close, and was not refused.
   */
  readonly isStopAsked: boolean;
}

/**
 * A command that was sent: the path it went to, the key of the place it
 * was sent from, and whether the page has been without that place since.
 */
interface SentCommand extends Pick<CommandForm, 'path'> {
  readonly isLeft: boolean;
  readonly place: string;
}

/**
 * Posts one form after the other, and says at once that one is under way. The fetcher alone says so a
 * moment late, in which a second press would send a command again, and gives up a form for the next one.
 */
const usePost = () => {
  const { data, state, submit } = useFetcher<CommandOutcome>();
  const [isPosting, setIsPosting] = useState(false);
  const turn = useMutableRef(Semaphore.makeUnsafe(1));

  return {
    data,
    isBusy: isPosting || state !== 'idle',
    post: ({ fields, path }: CommandForm, onSent: () => void) => {
      const posted = crashOnRejection(() => {
        onSent();
        setIsPosting(true);

        return submit(fields, {
          action: path,
          method: 'post',
        }).finally(() => {
          setIsPosting(false);
        });
      });

      return Effect.runPromise(MutableRef.get(turn).withPermits(1)(posted));
    },
  };
};

/**
 * Keeps which command was sent last, and whether the page has been without the place it was sent from since.
 */
const useSentCommand = (places: readonly string[]) => {
  const [sent, setSent] = useState(Option.none<SentCommand>);

  const isLeaving = Option.exists(sent, (command) => {
    return !command.isLeft && !Array.contains(places, command.place);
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
    note: ({ path }: CommandForm, place: string) => {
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
 * Whether the last command was sent from this place, which the page has had ever since.
 */
const isSentFrom = (place: string, sent: Option.Option<SentCommand>): boolean => {
  return Option.exists(sent, (command) => {
    return !command.isLeft && command.place === place;
  });
};

/**
 * Whether the last command asks the Stage to close.
 */
const isStopSent = Option.exists<SentCommand>(({ path }) => {
  return path === STOP_FORM.path;
});

/**
 * Sends commands to the Launcher's routes from the places the page has now, given by their
 * keys, and says what became of the last one where it was sent from. A refusal is said only
 * until the page is without the place the command was sent from, such as its screen: by
 * then the Stage has said itself what it does, and anywhere else the words are of no use.
 */
export const useCommand = (places: readonly string[]): Commands => {
  const { data, isBusy, post } = usePost();
  const { note, sent } = useSentCommand(places);
  const refusal = !isBusy && data?.kind === 'failed' ? Option.some(refusalWords(data.failure)) : Option.none<readonly string[]>();

  return {
    from: (place) => {
      return {
        isBusy,
        refusal: Option.filter(refusal, Function.constant(isSentFrom(place, sent))),
        send: (form) => {
          return post(form, () => {
            note(form, place);
          });
        },
      };
    },
    isStopAsked: isStopSent(sent) && Option.isNone(refusal),
  };
};
