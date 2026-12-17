import { Array, Context, Effect, FileSystem, Function, Match, Number, Option, Path, type PlatformError, Ref, Schema } from 'effect';

import { type SpecWorkspace, writeSpec } from '#src/features/authoring/api/spec-workspace.ts';
import { AUTHORING_INSTRUCTIONS } from '#src/features/authoring/model/authoring-instructions.ts';
import type { CaseAuthor, Judgement } from '#src/features/authoring/model/case-author.ts';
import { Claude, type ClaudeTask } from '#src/features/claude/api/claude.ts';
import type { CaseId } from '#src/features/plan/model/case-id.ts';
import { type PlannedCase, PlannedCaseSchema } from '#src/features/plan/model/plan.ts';
import type { SpecOutcome } from '#src/features/run/model/spec-outcome.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * Separates the sections of a prompt by a blank line.
 */
const PROMPT_SECTION_SEPARATOR = '\n\n';

/**
 * The complete source of a spec file.
 */
const SpecSourceSchema = Schema.NonEmptyString.annotate({
  description: 'The complete source of the spec file.',
});

/**
 * Claude's answer when it writes the first spec of a case.
 */
const FirstSpecAnswerSchema = Schema.Struct({
  spec: SpecSourceSchema,
});

/**
 * Claude's answer when it judges a failed run: the app is at fault, or the spec, which it then repairs.
 */
const JudgementAnswerSchema = Schema.Union([
  Schema.Struct({
    explanation: Schema.NonEmptyString,
    fault: Schema.Literal('app'),
  }),
  Schema.Struct({
    explanation: Schema.NonEmptyString,
    fault: Schema.Literal('spec'),
    spec: SpecSourceSchema,
  }),
]);

/**
 * Writes a planned case as the JSON Claude reads it in.
 */
const encodeCase = Schema.encodeEffect(Schema.fromJsonString(PlannedCaseSchema));

/**
 * What an author works with: the case, what the person running the tests says about the site (its context), the model
 * that writes, and the workspace its specs go to.
 */
export interface AuthoringOptions {
  readonly context: Option.Option<string>;
  readonly model: string;
  readonly planned: PlannedCase;
  readonly workspace: SpecWorkspace;
}

/**
 * Where Claude finds the screenshot of a failed run, as far as the browser kept one.
 */
const screenshotNote = (outcome: SpecOutcome) => {
  return Option.match(outcome.screenshot, {
    onNone: Function.constant('No screenshot was kept.'),
    onSome: (file) => {
      return `The screenshot of the failure is ${file}; Playwright's error context is next to it.`;
    },
  });
};

/**
 * The case as Claude reads it, followed by the context of the site where the person running the tests gave one.
 */
const withContext = (caseJson: string, context: Option.Option<string>) => {
  const about = Option.map(context, (text) => {
    return `What the person running the tests says about the site:\n\n${text}`;
  });

  return Array.join([caseJson, ...Option.toArray(about)], PROMPT_SECTION_SEPARATOR);
};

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
  return Array.join([`The spec ${specFile} failed for this case:`, caseJson, 'Playwright reported:', failure, screenshotNote(outcome), 'Judge who is at fault.'], PROMPT_SECTION_SEPARATOR);
};

/**
 * The failure of a spec that could not be saved, as a tool failure of the case.
 */
const saveFailed = (caseId: CaseId) => {
  return (cause: PlatformError.PlatformError) => {
    return ToolFailed.make({
      message: `Could not save the spec of case ${caseId}: ${cause.message}`,
      output: '',
    });
  };
};

/**
 * Saves a spec as the next attempt of the case and returns its absolute path.
 */
type SaveSpec = (source: string) => Effect.Effect<string, ToolFailed>;

/**
 * Creates the saver of a case's specs, which numbers each spec it saves in the workspace as the next attempt.
 */
const specSaver = Effect.fnUntraced(function* ({ planned, workspace }: AuthoringOptions) {
  const files = yield* Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));
  const attempts = yield* Ref.make(0);

  /**
   * Saves a spec as the next attempt of the case.
   */
  const save: SaveSpec = Effect.fnUntraced(function* (source: string) {
    const attempt = yield* Ref.updateAndGet(attempts, Number.increment);

    return yield* writeSpec(workspace, `${planned.id}.${attempt}.spec.ts`, source).pipe(Effect.mapError(saveFailed(planned.id)), Effect.provideContext(files));
  });

  return save;
});

/**
 * What the steps of one case's author share: Claude, the authoring options, the case as JSON and the saver of its
 * specs.
 */
interface AuthoringSession {
  readonly caseJson: string;
  readonly claude: (typeof Claude)['Service'];
  readonly options: AuthoringOptions;
  readonly save: SaveSpec;
}

/**
 * Has Claude answer a prompt about the case under the authoring instructions, in the given structure.
 */
const askClaude = <Answer>({ claude, options }: AuthoringSession, answer: ClaudeTask<Answer>['answer'], prompt: string) => {
  return claude.runTask({
    access: options.workspace.access,
    answer,
    instructions: AUTHORING_INSTRUCTIONS,
    model: options.model,
    prompt,
  });
};

/**
 * Has Claude write the first spec of the case and saves it.
 */
const writeFirstSpec = Effect.fnUntraced(function* (session: AuthoringSession) {
  const answer = yield* askClaude(session, FirstSpecAnswerSchema, firstSpecPrompt(session.caseJson));

  return yield* session.save(answer.spec);
});

/**
 * What Claude says when it blames the spec: why, and the repaired source.
 */
interface SpecBlame {
  readonly explanation: string;
  readonly spec: string;
}

/**
 * Saves the spec Claude repaired and judges the spec at fault.
 */
const repairedJudgement = Effect.fnUntraced(function* ({ explanation, spec }: SpecBlame, save: SaveSpec) {
  const repairedSpec = yield* save(spec);

  const repaired: Judgement = {
    explanation,
    fault: 'spec',
    repairedSpec,
  };

  return repaired;
});

/**
 * Turns Claude's judgement of a failed run into the author's, saving the repaired spec when the spec was at fault.
 */
const judgementOf = (answer: typeof JudgementAnswerSchema.Type, save: SaveSpec) => {
  return Match.value(answer).pipe(
    Match.discriminatorsExhaustive('fault')({
      app: ({ explanation }) => {
        return Effect.succeed<Judgement>({
          explanation,
          fault: 'app',
        });
      },
      spec: (blame) => {
        return repairedJudgement(blame, save);
      },
    }),
  );
};

/**
 * Creates the judge of the case's failed runs: Claude judges a failed run of a spec, and the repaired spec is saved
 * when the spec was at fault.
 */
const failedRunJudge = (session: AuthoringSession): CaseAuthor['judge'] => {
  return Effect.fnUntraced(function* (spec: string, outcome: SpecOutcome, failure: string) {
    const answer = yield* askClaude(
      session,
      JudgementAnswerSchema,
      judgePrompt({
        caseJson: session.caseJson,
        failure,
        outcome,
        specFile: spec,
      }),
    );

    return yield* judgementOf(answer, session.save);
  });
};

/**
 * Claude as the author of one case's spec: it writes the first spec from the planned case and, after a failed run,
 * judges whether the app or the spec is at fault and repairs a faulty spec. Each spec is saved in the workspace
 * under the case's id and the number of the attempt.
 */
export const claudeAuthor = Effect.fnUntraced(function* (options: AuthoringOptions) {
  const claude = yield* Claude;
  const save = yield* specSaver(options);
  const caseJson = yield* Effect.orDie(encodeCase(options.planned));

  const session: AuthoringSession = {
    caseJson: withContext(caseJson, options.context),
    claude,
    options,
    save,
  };

  const author: CaseAuthor = {
    firstSpec: writeFirstSpec(session),
    judge: failedRunJudge(session),
  };

  return author;
});
