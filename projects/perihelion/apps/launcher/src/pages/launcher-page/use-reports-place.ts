import { Boolean, Option } from 'effect';
import { useState } from 'react';

import type { ReportsState } from '#src/features/reports/model/reports-state.ts';
import { reportsForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { useCommand } from '#src/pages/launcher-page/use-command.ts';

/**
 * The screen that leaves the poster to nothing else, unless the person asks for it there.
 */
const WARNING_KEY = 'flash-warning';

/**
 * The key the page's commands about reports are sent from: the same on every screen, so a refusal is said on each.
 */
const REPORTS_KEY = 'reports';

/**
 * The place of the poster where the reports are asked about, explained and changed.
 */
export interface ReportsPlace {
  readonly answer: (areSent: boolean) => void;
  readonly close: () => void;
  /**
   * Whether it is open because of the question, which only an answer closes.
   */
  readonly isAsked: boolean;
  /**
   * Whether an answer is still under way.
   */
  readonly isBusy: boolean;
  readonly isOpen: boolean;
  /**
   * What to say of the last answer, where it could not be kept.
   */
  readonly refusal: Option.Option<string>;
  readonly toggle: () => void;
}

/**
 * Whether the person has opened the place. On the warning of flashing light it is closed, unless it was opened there.
 */
const useOpened = (screenKey: string) => {
  const [openedOn, setOpenedOn] = useState(Option.none<string>());

  return {
    isOpened: Option.exists(openedOn, (key) => {
      return screenKey !== WARNING_KEY || key === WARNING_KEY;
    }),
    open: () => {
      setOpenedOn(Option.some(screenKey));
    },
    shut: () => {
      setOpenedOn(Option.none());
    },
  };
};

/**
 * Sends the person's answer, and knows whether they have read why the last one could not be kept.
 */
const useAnswer = () => {
  const { isBusy, refusal, send } = useCommand(REPORTS_KEY);
  const [isRead, setIsRead] = useState(false);

  return {
    isBusy,
    isUnread: Option.isSome(refusal) && !isRead,
    markRead: () => {
      setIsRead(true);
    },
    refusal,
    send: (areSent: boolean) => {
      setIsRead(false);
      void send(reportsForm(areSent));
    },
  };
};

/**
 * Opens and closes the place of the reports. The question stands open until it is answered, on every screen but the
 * warning of flashing light. After that the person opens it. An answer that could not be kept holds it open, so that
 * it is read.
 */
export const useReportsPlace = (reports: ReportsState, screenKey: string): ReportsPlace => {
  const { isOpened, open, shut } = useOpened(screenKey);
  const { isBusy, isUnread, markRead, refusal, send } = useAnswer();
  const isAsked = reports === 'unasked' && screenKey !== WARNING_KEY;
  const isOpen = Boolean.some([isAsked, isOpened, isUnread]);

  /**
   * Closes what the person opened, and what a refusal holds open.
   */
  const close = () => {
    shut();
    markRead();
  };

  return {
    answer: (areSent) => {
      // The first answer closes the place, and a later one leaves it open to say what holds now.
      if (reports === 'unasked') {
        shut();
      }

      send(areSent);
    },
    close,
    isAsked,
    isBusy,
    isOpen,
    // While the place closes it keeps its words, and once it opens again a refusal that was read is gone.
    refusal: Option.filter(refusal, () => {
      return isUnread || !isOpen;
    }),
    toggle: isOpen ? close : open,
  };
};
