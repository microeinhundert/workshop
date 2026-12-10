import { Array, Effect, Function, Option, pipe, Predicate, Record, Schema } from 'effect';
import { Yaml } from 'effect/encoding';

/**
 * The `on:` of a workflow: an event name, a list of them or an object keyed by them.
 */
const TriggersSchema = Schema.Union([Schema.String, Schema.Array(Schema.String), Schema.Record(Schema.String, Schema.Unknown)]);

/**
 * A workflow, as far as the merge gate reads it: the events that trigger it and the jobs, each with the `name:` that
 * becomes its check's name.
 */
const PullRequestWorkflowSchema = Schema.Struct({
  jobs: Schema.Record(
    Schema.String,
    Schema.Struct({
      name: Schema.optionalKey(Schema.String),
    }),
  ),
  on: TriggersSchema,
});

/**
 * A workflow, decoded.
 */
export type PullRequestWorkflow = typeof PullRequestWorkflowSchema.Type;

/**
 * The events that start pull request checks.
 */
const PULL_REQUEST_EVENTS: readonly string[] = ['pull_request', 'pull_request_target'];

/**
 * Decodes a parsed YAML document as a workflow.
 */
const decodeWorkflowDocument = Schema.decodeUnknownEffect(PullRequestWorkflowSchema);

/**
 * Reads a workflow's text with YAML 1.2's core schema, which keeps its `on` a key, and decodes it.
 */
export const decodePullRequestWorkflow = (text: string) => {
  return Effect.flatMap(Effect.fromResult(Yaml.parse(text)), decodeWorkflowDocument);
};

/**
 * Whether a value is a list of event names.
 */
const isEventList = Schema.is(Schema.Array(Schema.String));

/**
 * The names of the events a workflow is triggered by.
 */
const eventsOf = (workflow: PullRequestWorkflow): readonly string[] => {
  if (Predicate.isString(workflow.on)) {
    return [workflow.on];
  }

  if (isEventList(workflow.on)) {
    return workflow.on;
  }

  return Record.keys(workflow.on);
};

/**
 * The names of the checks a workflow's jobs report, where it runs on a pull request: a job's `name:`, its key where it
 * has none; nothing for a workflow that no pull request event triggers.
 */
export const pullRequestCheckNames = (workflow: PullRequestWorkflow) => {
  return pipe(
    Option.some(workflow),
    Option.filter((held) => {
      return Array.some(eventsOf(held), (event) => {
        return Array.contains(PULL_REQUEST_EVENTS, event);
      });
    }),
    Option.match({
      onNone: Function.constant<readonly string[]>([]),
      onSome: (held) => {
        return Array.map(Record.toEntries(held.jobs), ([key, job]) => {
          return job.name ?? key;
        });
      },
    }),
  );
};
