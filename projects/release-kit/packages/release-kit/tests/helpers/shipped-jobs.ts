import { Array, Effect, Function, Option, pipe, Predicate, Record, Schema, String } from 'effect';
import { Yaml } from 'effect/encoding';

import { shippedWorkflow, shippedWorkflowFile } from '#src/shared/api/shipped-workflow.ts';

/**
 * A job of the reusable workflow, as far as a scenario reads it: the jobs it needs, the condition that starts it, the
 * concurrency group it runs in and the permissions its token is given.
 */
const ShippedJobSchema = Schema.Struct({
  concurrency: Schema.Struct({
    group: Schema.String,
  }).pipe(Schema.optionalKey),
  if: Schema.optionalKey(Schema.String),
  needs: Schema.Union([Schema.String, Schema.Array(Schema.String)]).pipe(Schema.optionalKey),
  permissions: Schema.Record(Schema.String, Schema.Literals(['read', 'write'])).pipe(Schema.optionalKey),
});

/**
 * A job of the reusable workflow.
 */
export type ShippedJob = typeof ShippedJobSchema.Type;

/**
 * The jobs of the reusable workflow by their key.
 */
export type ShippedJobs = { readonly [Key in string]: ShippedJob };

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
 * How a job of a run ended: it ran and succeeded, ran and failed (a matrix job where a leg did), or was skipped.
 */
export type JobOutcome = 'failure' | 'skipped' | 'success';

/**
 * How the jobs of a run ended so far, by their key.
 */
export type JobOutcomes = { readonly [Key in string]: JobOutcome };

/**
 * The outcomes with a job's added.
 */
export const ended = (key: string, outcome: JobOutcome) => {
  return (outcomes: JobOutcomes): JobOutcomes => {
    return Record.set(outcomes, key, outcome);
  };
};

/**
 * The run's value of each expression a concurrency group may hold, by the expression's name.
 */
export type GroupValues = { readonly [Name in string]: string };

/**
 * A run as far as it got: how its jobs ended so far, and the plan job's outputs.
 */
export interface RunSoFar {
  readonly outcomes: JobOutcomes;
  readonly outputs: PlanOutputs;
}

/**
 * One comparison of a job's `if` with a plan output: `needs.plan.outputs.<name> == '<text>'`, or `!=`.
 */
const OUTPUT_COMPARISON = /needs\.plan\.outputs\.(?<name>[\w-]+) (?<operator>==|!=) '(?<text>[^']*)'/gu;

/**
 * A status check function in a job's `if`, which replaces the `success()` GitHub Actions otherwise puts before it.
 */
const STATUS_FUNCTION = /\b(?:always|cancelled|failure|success)\(\)/u;

/**
 * The one use of status check functions the helper reads: the job starts unless a job before it failed or the run was
 * cancelled, also where a job it needs was skipped.
 */
const UNLESS_FAILED = '!failure() && !cancelled()';

/**
 * How an expression of the workflow file starts.
 */
const EXPRESSION_START = '${{';

/**
 * The jobs of a workflow's text by their key; a text that is no YAML, or holds no jobs, dies naming the file and, for a
 * plain scalar with a colon and a space in it, the quoting that fixes it.
 */
export const jobsOfWorkflow = Effect.fn('jobsOfWorkflow')(function* (text: string, file: string) {
  const parsed = yield* Effect.fromResult(Yaml.parse(text)).pipe(
    Effect.mapError((error) => {
      return `The shipped workflow ${file} is not valid YAML: ${error.message}. If it names a plain scalar holding a colon and a space (an \`if\` or a \`name\`, say), quote the whole value.`;
    }),
  );

  const { jobs } = yield* decodeShippedJobs(parsed).pipe(
    Effect.mapError((error) => {
      return `The shipped workflow ${file} holds no jobs the scenarios can read: ${error.message}`;
    }),
  );

  return jobs;
}, Effect.orDie);

/**
 * The jobs of the reusable workflow release-kit ships, by their key, read from the workflow file itself: a scenario
 * starts each job as its `needs` and `if` say, inside the concurrency group it names, and gives it the token its
 * `permissions` ask for, so the file's own gates, groups and permissions are what the scenarios run under.
 */
export const shippedJobs = Effect.fn('shippedJobs')(function* () {
  const file = yield* shippedWorkflowFile();
  const text = yield* shippedWorkflow();

  return yield* jobsOfWorkflow(text, file);
}, Effect.orDie);

/**
 * The job of a key, which the shipped workflow has: a scenario naming another is a mistake in the scenario's helper.
 */
export const shippedJob = (jobs: ShippedJobs, key: string) => {
  return Effect.fromOption(Record.get(jobs, key)).pipe(Effect.orDie);
};

/**
 * The jobs a job needs directly, by their key.
 */
const needsOf = (job: ShippedJob): readonly string[] => {
  if (Predicate.isUndefined(job.needs)) {
    return [];
  }

  if (Predicate.isString(job.needs)) {
    return [job.needs];
  }

  return job.needs;
};

/**
 * Every job before a job: the ones it needs, and the ones those need. GitHub Actions judges a job's start by all of
 * them, so a skipped job skips the whole chain behind it.
 */
export const jobsBefore = (jobs: ShippedJobs, key: string): readonly string[] => {
  const direct = Option.match(Record.get(jobs, key), {
    onNone: Function.constant([]),
    onSome: needsOf,
  });

  return Array.dedupe(
    Array.flatMap(direct, (needed) => {
      return Array.prepend(jobsBefore(jobs, needed), needed);
    }),
  );
};

/**
 * Whether every comparison of a job's `if` with a plan output holds; a job comparing none passes.
 */
const outputsStart = (condition: string, outputs: PlanOutputs) => {
  return pipe(
    condition,
    String.matchAll(OUTPUT_COMPARISON),
    Array.fromIterable,
    Array.every(({ groups }) => {
      const output = Option.getOrElse(Record.get(outputs, groups?.name ?? ''), Function.constant(''));

      return (output === groups?.text) === (groups?.operator === '==');
    }),
  );
};

/**
 * Whether a job of the shipped workflow starts, as GitHub Actions decides it from the jobs before it
 * ({@link jobsBefore}) and its `if`. Without a status check function in its `if`, a job starts only where every job
 * before it succeeded, so one failed or skipped job skips it; with `!failure() && !cancelled()` it starts unless one of
 * them failed, also behind a skipped one. Then every comparison of its `if` with a plan output must hold. The helper
 * reads no other use of a status check function, and no job before the ones before it ended: both are mistakes in the
 * scenario's helper.
 */
export const startedBy = Effect.fn('startedBy')(function* (jobs: ShippedJobs, key: string, { outcomes, outputs }: RunSoFar) {
  const job = yield* shippedJob(jobs, key);
  const condition = job.if ?? '';
  const isUnlessFailed = String.includes(condition, UNLESS_FAILED);

  if (STATUS_FUNCTION.test(String.replaceAll(condition, UNLESS_FAILED, ''))) {
    return yield* Effect.die(`The scenario helper reads no status check function but \`${UNLESS_FAILED}\`: ${key} has \`${condition}\`.`);
  }

  const before = yield* Effect.forEach(
    jobsBefore(jobs, key),
    (needed) => {
      return Option.match(Record.get(outcomes, needed), {
        onNone: () => {
          return Effect.die(`The scenario helper started ${key} before ${needed}, which it needs, ended.`);
        },
        onSome: (outcome) => {
          return Effect.succeed(outcome);
        },
      });
    },
    {
      concurrency: 1,
    },
  );

  const isBehindCleanChain = isUnlessFailed
    ? !Array.contains(before, 'failure')
    : Array.every(before, (outcome) => {
        return outcome === 'success';
      });

  return isBehindCleanChain && outputsStart(condition, outputs);
});

/**
 * The concurrency group a job runs in, none for a job that names none: its `concurrency.group` with each expression
 * replaced by the run's value of it (`github.repository`, `inputs.config`, and a matrix leg's `matrix.target` and
 * `matrix.lane`). An expression the run has no value for is a mistake in the scenario's helper.
 */
export const groupOf = Effect.fn('groupOf')(function* (job: ShippedJob, values: GroupValues) {
  const group = job.concurrency?.group;

  if (Predicate.isUndefined(group)) {
    return Option.none<string>();
  }

  const named = Array.reduce(Record.toEntries(values), group, (text, [name, value]) => {
    return String.replaceAll(text, `\${{ ${name} }}`, value);
  });

  if (String.includes(named, EXPRESSION_START)) {
    return yield* Effect.die(`The scenario helper has no value for an expression of the concurrency group \`${group}\`.`);
  }

  return Option.some(named);
});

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
