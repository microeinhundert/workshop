import { Array, Effect, Function, Option, pipe, Record, Schema, String } from 'effect';
import { Yaml } from 'effect/encoding';

import { shippedWorkflow } from '#src/shared/api/shipped-workflow.ts';

/**
 * A job of the reusable workflow, as far as a scenario reads it: the condition that starts it and the permissions its
 * token is given.
 */
const ShippedJobSchema = Schema.Struct({
  if: Schema.optionalKey(Schema.String),
  permissions: Schema.Record(Schema.String, Schema.Literals(['read', 'write'])).pipe(Schema.optionalKey),
});

/**
 * A job of the reusable workflow.
 */
export type ShippedJob = typeof ShippedJobSchema.Type;

/**
 * The reusable workflow, as far as a scenario reads it: its jobs by their key.
 */
const ShippedJobsSchema = Schema.Struct({
  jobs: Schema.Record(Schema.String, ShippedJobSchema),
});

/**
 * Decodes the parsed workflow.
 */
const decodeShippedJobs = Schema.decodeUnknownEffect(ShippedJobsSchema);

/**
 * The outputs of the plan job that start or skip the later jobs, as the text the workflow compares them with.
 */
export type PlanOutputs = { readonly [Name in string]: string };

/**
 * One comparison of a job's `if` with a plan output: `needs.plan.outputs.<name> == '<text>'`, or `!=`.
 */
const OUTPUT_COMPARISON = /needs\.plan\.outputs\.(?<name>[\w-]+) (?<operator>==|!=) '(?<text>[^']*)'/gu;

/**
 * The jobs of the reusable workflow release-kit ships, by their key, read from the workflow file itself: a scenario
 * starts each job as its `if` says and gives it the token its `permissions` ask for, so the file's own gates and
 * permissions are what the scenarios run under.
 */
export const shippedJobs = Effect.fn('shippedJobs')(function* () {
  const text = yield* shippedWorkflow();
  const parsed = yield* Effect.fromResult(Yaml.parse(text));
  const { jobs } = yield* decodeShippedJobs(parsed);

  return jobs;
}, Effect.orDie);

/**
 * The job of a key, which the shipped workflow has: a scenario naming another is a mistake in the scenario's helper.
 */
export const shippedJob = (jobs: { readonly [Key in string]: ShippedJob }, key: string) => {
  return Effect.fromOption(Record.get(jobs, key)).pipe(Effect.orDie);
};

/**
 * Whether the plan job's outputs start a job: every comparison of its `if` with a plan output holds. A job without an
 * `if`, or one comparing no plan output, starts.
 */
export const startedBy = (job: ShippedJob, outputs: PlanOutputs) => {
  return pipe(
    job.if ?? '',
    String.matchAll(OUTPUT_COMPARISON),
    Array.fromIterable,
    Array.every(({ groups }) => {
      const output = Option.getOrElse(Record.get(outputs, groups?.name ?? ''), Function.constant(''));

      return (output === groups?.text) === (groups?.operator === '==');
    }),
  );
};

/**
 * Whether a job's token is granted a level of a scope: `write` grants `read` too, and a scope the job does not name is
 * not granted, since the workflow's own `permissions` are `{}`.
 */
export const grants = (job: ShippedJob, scope: string, level: 'read' | 'write') => {
  const granted = Record.get(job.permissions ?? {}, scope);

  return Option.exists(granted, (held) => {
    return held === 'write' || held === level;
  });
};
