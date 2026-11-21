import { Array, Effect, type FileSystem, Option, type Path, Ref, Schema } from 'effect';

import { AUTHORING_INSTRUCTIONS } from '#src/authoring/authoring-instructions.ts';
import type { CaseAuthor, Judgement } from '#src/authoring/case-author.ts';
import { type SpecWorkspace, writeSpec } from '#src/authoring/spec-workspace.ts';
import type { SpecOutcome } from '#src/browser/spec-outcome.ts';
import { Claude } from '#src/claude/claude.ts';
import { type PlannedCase, PlannedCaseSchema } from '#src/plan/plan.ts';

/**
 * The complete source of a spec file.
 */
const SpecSourceSchema = Schema.NonEmptyString.annotate({ description: 'The complete source of the spec file.' });

/**
 * Claude's answer when it writes the first spec of a case.
 */
const FirstSpecAnswerSchema = Schema.Struct({ spec: SpecSourceSchema });

/**
 * Claude's answer when it judges a failed run: the app is at fault, or the spec, which it then repairs.
 */
const JudgementAnswerSchema = Schema.Union([
  Schema.Struct({ explanation: Schema.NonEmptyString, fault: Schema.Literal('app') }),
  Schema.Struct({ explanation: Schema.NonEmptyString, fault: Schema.Literal('spec'), spec: SpecSourceSchema }),
]);

/**
 * Writes a planned case as the JSON Claude reads it in.
 */
const encodeCase = Schema.encodeEffect(Schema.fromJsonString(PlannedCaseSchema));

/**
 * What an author works with: the case, the model that writes, and the workspace its specs go to.
 */
export interface AuthoringOptions {
  readonly model: string;
  readonly planned: PlannedCase;
  readonly workspace: SpecWorkspace;
}

/**
 * Where Claude finds what the browser kept of a failed run, as far as it kept anything.
 */
const keptFiles = (outcome: SpecOutcome) => {
  const screenshot = Option.match(outcome.screenshot, {
    onNone: () => {
      return 'No screenshot was kept.';
    },
    onSome: (file) => {
      return `The screenshot of the failure is ${file}; Playwright's error context is next to it.`;
    },
  });

  return screenshot;
};

/**
 * Separates the sections of a prompt by a blank line.
 */
const PROMPT_SECTION_SEPARATOR = '\n\n';

/**
 * What Claude reads when it writes the first spec of a case.
 */
const firstSpecPrompt = (caseJson: string) => {
  return Array.join(['Write the spec for this case:', caseJson], PROMPT_SECTION_SEPARATOR);
};

/**
 * A failed run of a spec as Claude judges it: the spec's file, the case as JSON, what Playwright reported and what
 * the browser kept.
 */
interface FailedRun {
  readonly caseJson: string;
  readonly failure: string;
  readonly outcome: SpecOutcome;
  readonly specFile: string;
}

/**
 * What Claude reads when it judges a failed run of a spec.
 */
const judgePrompt = ({ caseJson, failure, outcome, specFile }: FailedRun) => {
  return Array.join([`The spec ${specFile} failed for this case:`, caseJson, 'Playwright reported:', failure, keptFiles(outcome), 'Judge who is at fault.'], PROMPT_SECTION_SEPARATOR);
};

/**
 * Claude as the author of one case's spec: it writes the first spec from the planned case and, after a failed run,
 * judges whether the app or the spec is at fault and repairs a faulty spec. Each spec is saved in the workspace
 * under the case's id and the number of the attempt.
 */
export const claudeAuthor = Effect.fnUntraced(function* ({ model, planned, workspace }: AuthoringOptions) {
  const claude = yield* Claude;
  const files = yield* Effect.context<FileSystem.FileSystem | Path.Path>();
  const attempts = yield* Ref.make(0);
  const caseJson = yield* Effect.orDie(encodeCase(planned));
  const task = { access: workspace.access, instructions: AUTHORING_INSTRUCTIONS, model };

  /**
   * Saves a spec as the next attempt of the case and returns its path inside this package.
   */
  const save = Effect.fnUntraced(function* (source: string) {
    const attempt = yield* Ref.updateAndGet(attempts, (count) => {
      return count + 1;
    });

    return yield* writeSpec(workspace, `${planned.id}.${attempt}.spec.ts`, source).pipe(Effect.orDie, Effect.provideContext(files));
  });

  /**
   * Has Claude write the first spec of the case and saves it.
   */
  const firstSpec = Effect.gen(function* () {
    const answer = yield* claude.runTask({ ...task, answer: FirstSpecAnswerSchema, prompt: firstSpecPrompt(caseJson) });

    return yield* save(answer.spec);
  });

  /**
   * Has Claude judge a failed run of a spec and saves the repaired spec when the spec was at fault.
   */
  const judge = Effect.fnUntraced(function* (spec: string, outcome: SpecOutcome, failure: string) {
    const answer = yield* claude.runTask({ ...task, answer: JudgementAnswerSchema, prompt: judgePrompt({ caseJson, failure, outcome, specFile: `${workspace.packageRoot}/${spec}` }) });

    if (answer.fault === 'app') {
      const blamed: Judgement = { explanation: answer.explanation, fault: 'app' };

      return blamed;
    }

    const repairedSpec = yield* save(answer.spec);
    const repaired: Judgement = { explanation: answer.explanation, fault: 'spec', repairedSpec };

    return repaired;
  });

  const author: CaseAuthor = { firstSpec, judge };

  return author;
});
