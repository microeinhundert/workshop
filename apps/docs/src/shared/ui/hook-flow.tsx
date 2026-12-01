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
        <code>harness.config.ts</code> at the repository root. A broken one is not ignored: calls are refused with the error and its fix.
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
 * A diagram of how harness-kit decides one hook call: the steps from Claude Code calling the hook to the merged
 * answer, and the four answers it can end with. Plain HTML, so it reads at any width and in both themes.
 */
export const HookFlow = (): ReactElement => {
  return (
    <figure className="not-prose my-6 rounded-xl border bg-fd-card p-4 sm:p-6">
      <ol className="relative flex flex-col gap-4 border-s-2 border-fd-primary/40 ps-6">
        {Array.map(FLOW_STEPS, (step, index) => {
          return (
            <li className="relative" key={step.title}>
              <span aria-hidden className="absolute -start-[2.15rem] top-0 flex size-6 items-center justify-center rounded-full bg-fd-primary text-xs font-semibold text-fd-primary-foreground">
                {index + 1}
              </span>
              <p className="font-medium text-fd-foreground">{step.title}</p>
              <p className="text-sm text-fd-muted-foreground">{step.detail}</p>
            </li>
          );
        })}
      </ol>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {Array.map(FLOW_OUTCOMES, (outcome) => {
          return (
            <div className="flex flex-col items-start gap-1.5 rounded-lg border bg-fd-background p-3" key={outcome.kind}>
              <Decision kind={outcome.kind} />
              <span className="text-sm text-fd-muted-foreground">{outcome.effect}</span>
            </div>
          );
        })}
      </div>
      <figcaption className="mt-4 text-center text-xs text-fd-muted-foreground">How harness-kit decides one hook call</figcaption>
    </figure>
  );
};
