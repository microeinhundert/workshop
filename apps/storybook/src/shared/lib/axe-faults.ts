import { Array, Effect, pipe, String } from 'effect';

import type { FindingInMode, FindingsInModes } from '#src/shared/lib/story-axe.ts';
import { decodeLookedInto, type LookedInto } from '#src/shared/model/axe-findings.ts';
import type { TestedStory } from '#src/shared/model/tested-story.ts';

/**
 * A finding as a line of a failed test.
 */
const lineOf = (verb: string) => {
  return ({ help, mode, rule, target }: FindingInMode): string => {
    return `${rule} ${verb} ${target}${String.isEmpty(mode) ? '' : ` ${mode}`}: ${help}`;
  };
};

/**
 * Whether an answer is one to what axe could not decide.
 */
const isAnswerTo = ({ rule, target }: FindingInMode, answer: LookedInto): boolean => {
  return answer.rule === rule && (document.querySelector(target)?.matches(answer.target) ?? false);
};

/**
 * Whether any of the answers is one to what axe could not decide.
 */
const isAnswered = (finding: FindingInMode, answers: readonly LookedInto[]): boolean => {
  return Array.some(answers, (answer) => {
    return isAnswerTo(finding, answer);
  });
};

/**
 * Whether axe still asks what an answer is to.
 */
const isAsked = (answer: LookedInto, undecided: readonly FindingInMode[]): boolean => {
  return Array.some(undecided, (finding) => {
    return isAnswerTo(finding, answer);
  });
};

/**
 * What is wrong with a story by what axe says of it: what breaks a rule, what axe could not decide and nobody has
 * looked into, and an answer of the story's own to something axe no longer asks.
 */
export const axeFaults = Effect.fn('axeFaults')(function* ({ undecided, violations }: FindingsInModes, parameters: TestedStory['parameters']) {
  const answers = yield* decodeLookedInto(parameters.undecided ?? []);
  const answersAnywhere = yield* decodeLookedInto(parameters.undecidedAnywhere ?? []);

  const open = Array.filter(undecided, (finding) => {
    return !isAnswered(finding, [...answers, ...answersAnywhere]);
  });

  const idle = Array.filter(answers, (answer) => {
    return !isAsked(answer, undecided);
  });

  return {
    idle: Array.map(idle, ({ rule, target }) => {
      return `${rule} is no longer undecided at ${target}: take the answer out of the story`;
    }),
    open: pipe(Array.map(open, lineOf('is undecided at')), Array.dedupe),
    violated: pipe(Array.map(violations, lineOf('is broken at')), Array.dedupe),
  };
}, Effect.orDie);
