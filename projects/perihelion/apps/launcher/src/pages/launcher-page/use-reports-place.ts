import { Function, Option } from 'effect';
import { useState } from 'react';

import type { ReportsState } from '#src/features/reports/model/reports-state.ts';
import { reportsForm } from '#src/pages/launcher-page/launcher-commands.ts';
import type { OpenedReports, ReportsPlace } from '#src/pages/launcher-page/launcher-view.ts';
import { type ReportsAnswer, standingRefusal } from '#src/pages/launcher-page/reports-words.ts';
import { type CommandSender, useCommand } from '#src/pages/launcher-page/use-command.ts';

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
   * Lets what a command to the Stage is answered with speak first, until the person turns to the reports again.
   */
  readonly giveWay: () => void;
  /**
   * Whether an answer is still under way.
   */
  readonly isBusy: boolean;
  /**
   * Whether the person has turned to the reports since they last asked something of the Stage.
   */
  readonly isLatest: boolean;
  readonly open: (from: OpenedReports) => void;
  readonly place: ReportsPlace;
  /**
   * What to say of an answer that could not be saved: of any until the person leaves the page, and of a no whenever
   * they come back to it, since a yes from before may hold again at the next start. Nothing while an answer is under
   * way, so that it is said anew where that one cannot be saved either.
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
 * Keeps what became of the last answer: how the reports stood before it, whether the person has read that it could not
 * be saved, and whether they have turned to the Stage since.
 */
const useLastAnswer = (reports: ReportsState, { isBusy, refusal }: CommandSender) => {
  const [answered, setAnswered] = useState(Option.none<ReportsAnswer>);
  const [isLatest, setIsLatest] = useState(true);
  const [isRead, setIsRead] = useState(false);
  const isUnsaved = Option.isSome(refusal) && !isRead;
  const standing = isBusy ? Option.none<readonly string[]>() : standingRefusal(reports);

  return {
    answering: isBusy ? answered : Option.none(),
    begin: () => {
      setAnswered(knownAnswer(reports));
      setIsLatest(true);
      setIsRead(false);
    },
    isLatest,
    isUnsaved,
    refusal: refusal.pipe(Option.filter(Function.constant(isUnsaved)), Option.orElse(Function.constant(standing))),
    setIsLatest,
    setIsRead,
  };
};

/**
 * Keeps whether the person has opened the page about reports, and
 * sends their answer. What that means for the window the view decides.
 */
export const useReportsPlace = (reports: ReportsState): ReportsControl => {
  const command = useCommand([REPORTS_KEY]).from(REPORTS_KEY);
  const { answering, begin, isLatest, isUnsaved, refusal, setIsLatest, setIsRead } = useLastAnswer(reports, command);
  const [openedOn, setOpenedOn] = useState(Option.none<OpenedReports>);

  return {
    answer: (areSent) => {
      begin();
      void command.send(reportsForm(areSent));
    },
    close: () => {
      setIsRead(true);
      setOpenedOn(Option.none());
    },
    giveWay: () => {
      setIsLatest(false);
    },
    isBusy: command.isBusy,
    isLatest,
    open: (from) => {
      setIsLatest(true);
      setOpenedOn(Option.some(from));
    },
    place: {
      answering,
      isUnsaved,
      openedOn,
    },
    refusal,
  };
};
