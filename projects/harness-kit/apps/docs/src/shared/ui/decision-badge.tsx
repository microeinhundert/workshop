import { LookupTable } from '@microeinhundert/effect-kit';
import type { ReactElement, ReactNode } from 'react';

/**
 * The answers a hook call can get that the docs mark with a badge: a refusal, a question for the person, a pass, and
 * text added to the agent's context.
 */
export type DecisionKind = 'allow' | 'ask' | 'context' | 'deny';

/**
 * Props of {@link Decision}: which answer it marks, and the words it shows, the answer's name by default.
 */
interface DecisionProps {
  readonly children?: ReactNode;
  readonly kind: DecisionKind;
}

/**
 * The colours of each answer's badge, from the decision tokens of `app.css`, which keep its text readable on its
 * background in light and dark.
 */
const DECISION_CLASSES = LookupTable.make<DecisionKind, string>({
  allow: 'border-(--decision-allow)/30 bg-(--decision-allow-bg) text-(--decision-allow)',
  ask: 'border-(--decision-ask)/30 bg-(--decision-ask-bg) text-(--decision-ask)',
  context: 'border-(--decision-context)/30 bg-(--decision-context-bg) text-(--decision-context)',
  deny: 'border-(--decision-deny)/30 bg-(--decision-deny-bg) text-(--decision-deny)',
});

/**
 * A small badge for one answer a hook call can get, in the colour the docs give it everywhere: deny red, ask amber,
 * allow green, context blue.
 */
export const Decision = ({ children, kind }: DecisionProps): ReactElement => {
  return (
    <span className={`inline-block rounded-md border px-[0.4em] py-[0.5em] align-baseline font-mono text-[0.8em] leading-none font-medium [text-box:trim-both_cap_alphabetic] ${DECISION_CLASSES.get(kind)}`} data-decision={kind}>
      {children ?? kind}
    </span>
  );
};
