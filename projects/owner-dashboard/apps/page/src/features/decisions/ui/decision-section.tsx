import { Array, type DateTime, Function, Option, Struct } from 'effect';
import type { ReactElement } from 'react';

import type { Decision } from '#src/features/decisions/model/decision.ts';
import { isObjected, objectionTo } from '#src/features/decisions/model/objection.ts';
import { momentWords } from '#src/shared/model/moment-words.ts';
import { newestFirst } from '#src/shared/model/newest-first.ts';
import type { OnOwnerChange } from '#src/shared/model/owner-change.ts';
import { ActionButton } from '#src/shared/ui/action-button.tsx';
import { ReferenceList } from '#src/shared/ui/reference-list.tsx';
import { Section } from '#src/shared/ui/section.tsx';
import { ShortenedList } from '#src/shared/ui/shortened-list.tsx';

import '#src/features/decisions/ui/decision-section.css';

/**
 * Props of {@link DecisionEntry}.
 */
interface DecisionEntryProps {
  readonly decision: Decision;
  readonly now: DateTime.Zoned;
  readonly onChange: OnOwnerChange;
}

/**
 * Props of {@link DecisionSection}: what was decided, and the time where the reader is.
 */
interface DecisionSectionProps extends Omit<DecisionEntryProps, 'decision'> {
  readonly decisions: readonly [Decision, ...Decision[]];
}

/**
 * What a decision is called whose text could not be read.
 */
const NAMELESS = 'A decision without a text';

/**
 * A decision with the button to object.
 */
const DecisionEntry = ({ decision, now, onChange }: DecisionEntryProps): ReactElement => {
  const { at, links, text, why } = decision;
  const objected = isObjected(decision);
  const name = Option.getOrElse(text, Function.constant(NAMELESS));
  const verb = objected ? 'Take back' : 'Object';

  return (
    <li className="decision" data-objected={objected}>
      <div>
        <h3 className="decision-name">{name}</h3>
        {objected && <p className="decision-detail">You objected. I look at it at my next check.</p>}
        {Option.isSome(why) && <p className="decision-detail">{why.value}</p>}
        <ReferenceList
          lead={Option.map(at, (time) => {
            return momentWords(time, now);
          })}
          references={links}
        />
      </div>
      <ActionButton
        name={`${verb}: ${name}`}
        onPress={() => {
          onChange(objectionTo(decision));
        }}
      >
        {verb}
      </ActionButton>
    </li>
  );
};

/**
 * What was decided without the owner, the newest first.
 */
export const DecisionSection = ({ decisions, now, onChange }: DecisionSectionProps): ReactElement => {
  return (
    <Section anchor="decisions" title="Decided without you">
      <p className="decision-lead">If one is wrong, object. I read it at my next check.</p>
      <ShortenedList
        entries={Array.map(newestFirst(decisions, Struct.get('at')), (decision) => {
          return <DecisionEntry decision={decision} key={decision.id} now={now} onChange={onChange} />;
        })}
      />
    </Section>
  );
};
