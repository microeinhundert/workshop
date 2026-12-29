import { Array } from 'effect';
import type { ReactElement, ReactNode } from 'react';

import { Decision, type DecisionKind } from '#src/shared/ui/decision-badge.tsx';

/**
 * One step a hook call goes through: what happens, and the detail that matters to the reader.
 */
interface FlowStep {
  readonly detail: ReactNode;
  readonly title: string;
}

/**
 * One answer the call ends with: its badge and what Claude Code and the agent do with it.
 */
interface FlowOutcome {
  readonly effect: string;
  readonly kind: DecisionKind;
}

/**
 * The steps of one hook call, from Claude Code calling the hook to the merged answer.
 */
const FLOW_STEPS: readonly FlowStep[] = [
  {
    detail: (
      <>
        It runs <code>harness-kit hook &lt;event&gt;</code> with the call as JSON on standard input.
      </>
    ),
    title: 'Claude Code calls the hook',
  },
  {
    detail: (
      <>
        <code>harness.config.ts</code> at the repository root. When it does not load, no Policy runs: the call goes on, and the agent reads the error with your next prompt.
      </>
    ),
    title: 'The configuration loads',
  },
  {
    detail: 'Those whose event, tool and agent type match, all at once, each under its own timeout. One that fails follows its fail mode: closed refuses, open lets through.',
    title: 'The Policies that apply decide',
  },
  {
    detail: "The first deny in the configuration's order wins, questions are joined into one, and context is added up.",
    title: 'Their Decisions merge into one answer',
  },
];

/**
 * The answers a call ends with, from the strictest.
 */
const FLOW_OUTCOMES: readonly FlowOutcome[] = [
  {
    effect: 'Exit 2: the call is blocked, and the agent reads the reason and a Fix: line.',
    kind: 'deny',
  },
  {
    effect: "Claude Code's permission prompt: the person decides.",
    kind: 'ask',
  },
  {
    effect: 'The call runs as the agent asked.',
    kind: 'allow',
  },
  {
    effect: 'Text added to what the agent reads, beside any other answer.',
    kind: 'context',
  },
];

/**
 * One step of the diagram, numbered: a grid row of its marker and a text column that may shrink below its longest word
 * (`minmax(0, 1fr)`) and breaks a word wider than itself, so no step reaches past the card on a phone. The marker takes
 * its place in the row instead of hanging into the card's padding, and a line joins it to the next step's. The title
 * sets its own leading, as the prose's headings do: a paragraph would inherit the prose's 1.75rem, which spaces a
 * wrapped title's lines twice as far apart as the step's text.
 */
const FlowStepItem = ({ number, step }: { readonly number: number; readonly step: FlowStep }): ReactElement => {
  return (
    <li className="relative grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 not-last:pb-4 not-last:after:absolute not-last:after:start-2.75 not-last:after:top-6 not-last:after:bottom-0 not-last:after:w-0.5 not-last:after:bg-fd-primary/40">
      <span aria-hidden className="row-span-2 flex size-6 items-center justify-center rounded-full bg-fd-primary text-xs font-semibold text-fd-primary-foreground" data-step-marker>
        {number}
      </span>
      <p className="leading-snug font-medium wrap-break-word text-fd-foreground">{step.title}</p>
      <p className="text-sm wrap-break-word text-fd-muted-foreground">{step.detail}</p>
    </li>
  );
};

/**
 * A diagram of how harness-kit decides one hook call: the steps from Claude Code calling the hook
 * to the merged answer, and the four answers it can end with. Plain HTML, so it reads at any
 * width and in both themes; the card keeps the `p-4` of the site's other cards at every width.
 */
export const HookFlow = (): ReactElement => {
  return (
    <figure className="not-prose my-6 rounded-xl border bg-fd-card p-4" data-hook-flow>
      <ol className="flex flex-col">
        {Array.map(FLOW_STEPS, (step, index) => {
          return <FlowStepItem key={step.title} number={index + 1} step={step} />;
        })}
      </ol>
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {Array.map(FLOW_OUTCOMES, (outcome) => {
          return (
            <div className="flex min-w-0 flex-col items-start gap-1.5 rounded-lg border bg-fd-background p-3" key={outcome.kind}>
              <Decision kind={outcome.kind} />
              <span className="text-sm wrap-break-word text-fd-muted-foreground">{outcome.effect}</span>
            </div>
          );
        })}
      </div>
      <figcaption className="mt-4 text-center text-xs text-fd-muted-foreground">How harness-kit decides one hook call</figcaption>
    </figure>
  );
};
