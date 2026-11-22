import { Schema } from 'effect';

/**
 * How a case ended: its spec passed; it failed because the app is at fault; or it is inconclusive because its spec
 * could not be made to work.
 */
const VerdictSchema = Schema.Literals(['passed', 'failed', 'inconclusive']);

/**
 * How a case ended.
 */
export type Verdict = typeof VerdictSchema.Type;

/**
 * One step of a case: what the user does and what the app is expected to show.
 */
const StepSchema = Schema.Struct({
  action: Schema.NonEmptyString,
  expected: Schema.NonEmptyString,
});

/**
 * The steps of a case: at least one.
 */
export const StepsSchema = Schema.Array(StepSchema).check(Schema.isMinLength(1));

/**
 * A file of the results folder, by its name inside the folder.
 */
const ResultFileSchema = Schema.String.check(
  Schema.isPattern(/^[a-z0-9][a-z0-9.-]*$/u, {
    message: 'Expected a file name inside the results folder',
  }),
);

/**
 * The outcome of one case: the user story it covers, the state it was seeded with, its steps and its verdict, with
 * the recording of the browser session when one was kept, the explanation of a verdict other than `passed`, and for
 * a failure a screenshot. `usesOneOffBuilder` marks a case whose spec seeded state of its own, beyond the
 * catalogue's builders. In the file, an absent value is an absent key.
 */
export const CaseResultSchema = Schema.Struct({
  explanation: Schema.OptionFromOptionalKey(Schema.String),
  id: ResultFileSchema,
  screenshot: Schema.OptionFromOptionalKey(ResultFileSchema),
  seededState: Schema.NonEmptyString,
  steps: StepsSchema,
  userStory: Schema.NonEmptyString,
  usesOneOffBuilder: Schema.Boolean,
  verdict: VerdictSchema,
  video: Schema.OptionFromOptionalKey(ResultFileSchema),
});

/**
 * The outcome of one case.
 */
export type CaseResult = typeof CaseResultSchema.Type;

/**
 * A case that was planned and did not run, with the reason.
 */
export const NotTestedSchema = Schema.Struct({
  reason: Schema.NonEmptyString,
  userStory: Schema.NonEmptyString,
});

/**
 * A case that was planned and did not run.
 */
export type NotTested = typeof NotTestedSchema.Type;

/**
 * The finding that a pull request has nothing to test, with the reason; the plan and the manifest share it.
 */
export const NothingToTestSchema = Schema.Struct({
  kind: Schema.Literal('nothing-to-test'),
  reason: Schema.NonEmptyString.annotate({
    description: 'Why the pull request changes nothing a user can see in the browser.',
  }),
});

/**
 * The manifest of a run that tested something: every case in the order they ran, with the planned cases that did not
 * run.
 */
const CasesManifestSchema = Schema.Struct({
  cases: Schema.Array(CaseResultSchema),
  kind: Schema.Literal('cases'),
  notTested: Schema.Array(NotTestedSchema),
});

/**
 * The manifest of a run that tested something.
 */
export type CasesManifest = typeof CasesManifestSchema.Type;

/**
 * The manifest of a results folder: every case of the run in the order they ran, with the planned cases that did not
 * run, or the finding that the pull request has nothing to test. It is the only contract between the `run` command,
 * which writes it, and the `report` command, which reads it.
 */
const ManifestSchema = Schema.Union([NothingToTestSchema, CasesManifestSchema]);

/**
 * The manifest of a results folder.
 */
export type Manifest = typeof ManifestSchema.Type;

/**
 * The manifest as the JSON text of its file.
 */
export const ManifestFileSchema = Schema.fromJsonString(ManifestSchema);

/**
 * Name of the manifest inside a results folder.
 */
export const MANIFEST_FILE = 'manifest.json';
