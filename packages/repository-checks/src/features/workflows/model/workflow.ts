import { Effect, Schema } from 'effect';
import { Yaml } from 'effect/encoding';

/**
 * The inputs a step passes its action, as far as the checks read them: a cache step's `path:`, `key:` and
 * `restore-keys:`, as text.
 */
const StepInputsSchema = Schema.Struct({
  key: Schema.optionalKey(Schema.String),
  path: Schema.optionalKey(Schema.String),
  'restore-keys': Schema.optionalKey(Schema.String),
});

/**
 * A step, as far as the checks read it: the action it uses, the command it runs and the inputs it passes the action.
 */
const StepSchema = Schema.Struct({
  run: Schema.optionalKey(Schema.String),
  uses: Schema.optionalKey(Schema.String),
  with: Schema.optionalKey(StepInputsSchema),
});

/**
 * A step of a job, decoded.
 */
export type WorkflowStep = typeof StepSchema.Type;

/**
 * A job, as far as the checks read it: its steps and the workflow it calls.
 */
const JobSchema = Schema.Struct({
  steps: StepSchema.pipe(Schema.Array, Schema.optionalKey),
  uses: Schema.optionalKey(Schema.String),
});

/**
 * A job of a workflow, decoded.
 */
export type WorkflowJob = typeof JobSchema.Type;

/**
 * A workflow, as far as the checks read it: its jobs by name.
 */
const WorkflowSchema = Schema.Struct({
  jobs: Schema.Record(Schema.String, JobSchema),
});

/**
 * A workflow, decoded.
 */
export type Workflow = typeof WorkflowSchema.Type;

/**
 * A workflow of the repository's workflows folder by its file name (`ci.yml`).
 */
export type NamedWorkflow = readonly [file: string, workflow: Workflow];

/**
 * Decodes a parsed YAML document as a workflow.
 */
const decodeWorkflowDocument = Schema.decodeUnknownEffect(WorkflowSchema);

/**
 * Reads a workflow's text with YAML 1.2's core schema (so its `on` stays a key and its comments are dropped) and
 * decodes it; it fails on text that is not YAML and on YAML of another shape.
 */
export const decodeWorkflow = (text: string) => {
  return Effect.flatMap(Effect.fromResult(Yaml.parse(text)), decodeWorkflowDocument);
};

/**
 * A composite action (`.github/actions/<name>/action.yml`), as far as the checks read it: its steps.
 */
const ActionSchema = Schema.Struct({
  runs: Schema.Struct({
    steps: StepSchema.pipe(Schema.Array, Schema.optionalKey),
  }),
});

/**
 * A composite action, decoded.
 */
export type Action = typeof ActionSchema.Type;

/**
 * Decodes a parsed YAML document as a composite action.
 */
const decodeActionDocument = Schema.decodeUnknownEffect(ActionSchema);

/**
 * Reads an action's text like {@link decodeWorkflow} reads a workflow's and decodes it; it fails on text that is not
 * YAML and on YAML of another shape.
 */
export const decodeAction = (text: string) => {
  return Effect.flatMap(Effect.fromResult(Yaml.parse(text)), decodeActionDocument);
};
