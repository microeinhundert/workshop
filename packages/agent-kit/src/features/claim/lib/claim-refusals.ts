import { Array, DateTime, Duration, Function, Match, Option } from 'effect';

import { type Holding, WRITE_MARGIN } from '#src/features/claim/lib/claim-decisions.ts';
import { hasLabel, type Issue, type IssueRef } from '#src/shared/model/github-issue-records.ts';
import { AGENT_PAUSE_LABEL, NEEDS_INFO_LABEL, READY_FOR_HUMAN_LABEL } from '#src/shared/model/task-labels.ts';

/**
 * The labels that keep a run off an issue, in the order the reason names them.
 */
const BLOCKING_LABELS = [READY_FOR_HUMAN_LABEL, NEEDS_INFO_LABEL, AGENT_PAUSE_LABEL];

/**
 * Why a run may not claim an issue at all: it carries a label that keeps the agents off it, or it is closed. None where
 * the issue may be claimed. The label `ready-for-human` is the one truth of a task being parked for the owner; once the
 * owner took it off, a claim may win and hands the task back.
 */
export const blockerOf = (ref: IssueRef, issue: Issue) => {
  const label = Array.findFirst(BLOCKING_LABELS, (blocking) => {
    return hasLabel(issue, blocking);
  });

  if (Option.isSome(label)) {
    return Option.some(`Issue #${ref.issue} carries the label ${label.value}, which keeps the agents off it.`);
  }

  return Match.value(issue.state).pipe(
    Match.when('closed', () => {
      return Option.some(`Issue #${ref.issue} is closed.`);
    }),
    Match.orElse(() => {
      return Option.none<string>();
    }),
  );
};

/**
 * What a run that did not win learns: who holds the issue until when, that its renewal was refused where the holder is
 * the run itself, and that no claim is live where nobody holds it.
 */
export const lossReasonOf = (ref: IssueRef, run: string, holding: Option.Option<Holding>) => {
  return Option.match(holding, {
    onNone: Function.constant(`Issue #${ref.issue} was not claimed, and no claim is live now: try again.`),
    onSome: (held) => {
      const until = DateTime.formatIso(held.until);

      if (held.run === run) {
        return `The renewal of run ${run} was refused: another run’s claim is live on issue #${ref.issue}. Run ${run} still holds it until ${until}.`;
      }

      return `Run ${held.run} holds issue #${ref.issue} until ${until}.`;
    },
  });
};

/**
 * Why a claim that would take a parked task back is refused: it leaves no time to write the state that clears the
 * failures.
 */
export const handBackTooShortReason = (ref: IssueRef, ttl: Duration.Duration) => {
  return `Issue #${ref.issue} was handed back, but a claim of ${Duration.toMinutes(ttl)} minutes leaves no time to write its state: claim for more than ${Duration.toMinutes(WRITE_MARGIN)} minutes.`;
};
