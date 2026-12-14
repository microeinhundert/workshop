import { Effect, Schema } from 'effect';
import { Yaml } from 'effect/encoding';

/**
 * The scopes a GitHub Actions `permissions:` block names, each with the level it grants or asks for.
 */
export const PermissionsSchema = Schema.Record(Schema.String, Schema.Literals(['none', 'read', 'write']));

/**
 * A `permissions:` block, scope by scope.
 */
export type Permissions = typeof PermissionsSchema.Type;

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
 * A job, as far as the checks read it: the `name:` that becomes its check's name, the permissions it asks for (or
 * grants the workflow it calls), the workflow it calls and its steps.
 */
const JobSchema = Schema.Struct({
  name: Schema.optionalKey(Schema.String),
  permissions: Schema.optionalKey(PermissionsSchema),
  steps: StepSchema.pipe(Schema.Array, Schema.optionalKey),
  uses: Schema.optionalKey(Schema.String),
});

/**
 * A job of a workflow, decoded.
 */
export type WorkflowJob = typeof JobSchema.Type;

/**
 * The `on:` of a workflow: an event name, a list of them or an object keyed by them.
 */
const TriggersSchema = Schema.Union([Schema.String, Schema.Array(Schema.String), Schema.Record(Schema.String, Schema.Unknown)]);

/**
 * A workflow, as far as the checks read it: the events that trigger it, the permissions it grants its jobs and its jobs
 * by key.
 */
const WorkflowSchema = Schema.Struct({
  jobs: Schema.Record(Schema.String, JobSchema),
  on: Schema.optionalKey(TriggersSchema),
  permissions: Schema.optionalKey(PermissionsSchema),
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
