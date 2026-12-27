import { Array, Function, Option } from 'effect';
import { type KeyboardEvent, type ReactElement, type RefObject, useId, useState } from 'react';

import { useReportsFocus } from '#src/pages/launcher-page/reports-focus.ts';
import { REPORTS_LEAVE_OUT, REPORTS_WORDS, type ReportsAnswer } from '#src/pages/launcher-page/reports-words.ts';
import { REPORTS_HOLD } from '#src/pages/launcher-page/sentry-words.ts';
import type { ReportsPlace } from '#src/pages/launcher-page/use-reports-place.ts';
import { ActionButton } from '#src/shared/ui/action-button.tsx';

/**
 * Props of {@link ReportsPanel}: whether reports are sent, and the place where that is asked and changed.
 */
interface ReportsPanelProps {
  readonly place: ReportsPlace;
  readonly reports: ReportsAnswer;
}

/**
 * Props of {@link ReportsTitle}: whether reports are sent, and what takes the focus.
 */
interface ReportsTitleProps extends Pick<ReportsPanelProps, 'reports'> {
  readonly titleRef: RefObject<HTMLHeadingElement | null>;
}

/**
 * What the panel says: what holds now, and while it closes what it last said, so its words do not change as they go.
 */
const useShownReports = (reports: ReportsAnswer, isOpen: boolean) => {
  const [shown, setShown] = useState(reports);

  // React renders again at once, before it shows anything of this render.
  if (isOpen && shown !== reports) {
    setShown(reports);
  }

  return shown;
};

/**
 * Does the work when Escape is pressed.
 */
const onEscape = (work: () => void) => {
  return ({ key }: KeyboardEvent) => {
    if (key === 'Escape') {
      work();
    }
  };
};

/**
 * The question or what holds, in its two lines.
 */
const ReportsTitle = ({ reports, titleRef }: ReportsTitleProps) => {
  const { title } = REPORTS_WORDS[reports];
  const [first, second] = title;

  return (
    <h2 className="reports-title" ref={titleRef} tabIndex={-1}>
      <span className="panel-line">{first}</span> <span className="panel-line">{second}</span>
    </h2>
  );
};

/**
 * What is sent and what is left out, and what follows from an answer or why the last one could not be kept.
 */
const ReportsText = ({ place: { refusal }, reports }: ReportsPanelProps) => {
  return (
    <div className="reports-words">
      <p>{REPORTS_HOLD}</p>
      <p className="reports-left-out">{REPORTS_LEAVE_OUT}</p>
      <p className={Option.isSome(refusal) ? 'reports-refusal' : 'reports-note'} role="status">
        {Option.getOrElse(refusal, Function.constant(REPORTS_WORDS[reports].note))}
      </p>
    </div>
  );
};

/**
 * The answers there are, all of one look, and once there is one a way to leave it as it is.
 */
const ReportsAnswers = ({ place: { answer, close, isBusy }, reports }: ReportsPanelProps) => {
  return (
    <div className="reports-answers">
      {Array.map(REPORTS_WORDS[reports].answers, ({ areSent, label }, index) => {
        return (
          <ActionButton
            isBusy={isBusy}
            key={index}
            label={label}
            look="other"
            onPress={() => {
              answer(areSent);
            }}
          />
        );
      })}
      {reports !== 'unasked' && <ActionButton isBusy={false} label="Close" look="other" onPress={close} />}
    </div>
  );
};

/**
 * The reports of the Launcher and the Stage: the question whether they may be sent, for which the poster makes room
 * below its name, and afterwards a quiet line at its top that says what holds and opens the same place again.
 */
export const ReportsPanel = ({ place, reports }: ReportsPanelProps): ReactElement => {
  const { close, isAsked, isOpen, toggle } = place;
  const panelId = useId();
  const { lineRef, panelRef, titleRef } = useReportsFocus(place);
  const shown = useShownReports(reports, isOpen);

  return (
    <>
      <section aria-label={Array.join(REPORTS_WORDS[shown].title, ' ')} className="reports" data-open={isOpen} id={panelId} inert={!isOpen} onKeyDown={onEscape(close)} ref={panelRef}>
        <ReportsTitle reports={shown} titleRef={titleRef} />
        <ReportsText place={place} reports={shown} />
        <ReportsAnswers place={place} reports={shown} />
      </section>
      {!isAsked && (
        <button aria-controls={panelId} aria-expanded={isOpen} className="reports-line" onClick={toggle} ref={lineRef} type="button">
          {REPORTS_WORDS[reports].line}
        </button>
      )}
    </>
  );
};
