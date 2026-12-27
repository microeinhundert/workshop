import { Function, Option } from 'effect';
import { useState } from 'react';

import type { ReportsState } from '#src/features/reports/model/reports-state.ts';
import { reportsForm } from '#src/pages/launcher-page/launcher-commands.ts';
import type { OpenedReports, ReportsPlace } from '#src/pages/launcher-page/launcher-view.ts';
import type { ReportsAnswer } from '#src/pages/launcher-page/reports-words.ts';
import { useCommand } from '#src/pages/launcher-page/use-command.ts';

/**
 * The key the page's commands about reports are sent from: the same on every screen, so a refusal is said on each.
 */
const REPORTS_KEY = 'reports';

/**
 * The page about reports: what the person has done with it, and what they can do.
 */
export interface ReportsControl {
  readonly answer: (areSent: boolean) => void;
  /**
   * Closes what the person opened, and what an answer that could not be saved holds open.
   */
  readonly close: () => void;
  /**
   * Whether an answer is still under way.
   */
  readonly isBusy: boolean;
  readonly open: (from: OpenedReports) => void;
  readonly place: ReportsPlace;
  /**
   * What to say of the last answer, where it could not be saved, until the person leaves the page.
   */
  readonly refusal: Option.Option<readonly string[]>;
}

/**
 * How the reports stand in a build that can report.
 */
const knownAnswer = Option.liftPredicate((reports: ReportsState): reports is ReportsAnswer => {
  return reports !== 'unavailable';
});

/**
 * Keeps whether the person has opened the page about reports, and sends their answer. What that means for the window
 * the view decides.
 */
export const useReportsPlace = (reports: ReportsState): ReportsControl => {
  const { isBusy, refusal, send } = useCommand(REPORTS_KEY);
  const [answered, setAnswered] = useState(Option.none<ReportsAnswer>());
  const [isRead, setIsRead] = useState(false);
  const [openedOn, setOpenedOn] = useState(Option.none<OpenedReports>());
  const isUnsaved = Option.isSome(refusal) && !isRead;

  return {
    answer: (areSent) => {
      setAnswered(knownAnswer(reports));
      setIsRead(false);
      void send(reportsForm(areSent));
    },
    close: () => {
      setIsRead(true);
      setOpenedOn(Option.none());
    },
    isBusy,
    open: (from) => {
      setOpenedOn(Option.some(from));
    },
    place: {
      answering: isBusy ? answered : Option.none(),
      isUnsaved,
      openedOn,
    },
    refusal: Option.filter(refusal, Function.constant(isUnsaved)),
  };
};
