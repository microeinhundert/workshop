import { Array, Boolean, Effect, Function, Option, pipe, Predicate, Record, Schema, String } from 'effect';
import { Yaml } from 'effect/encoding';

import { shippedWorkflow, shippedWorkflowFile } from '#src/shared/api/shipped-workflow.ts';
import type { JobGroup } from '#tests/helpers/concurrency-groups.ts';

/**
 * A step of a job, as far as a scenario reads it: the action it uses with its inputs, and the condition that runs it.
 */
const ShippedStepSchema = Schema.Struct({
  if: Schema.optionalKey(Schema.String),
  uses: Schema.optionalKey(Schema.String),
  with: Schema.Record(Schema.String, Schema.Unknown).pipe(Schema.optionalKey),
});

/**
 * A job of the reusable workflow, as far as a scenario reads it: the jobs it needs, the condition that starts it, the
 * concurrency group it runs in, the permissions its token is given, its steps, and whether a failed leg of its matrix
 * cancels the others, which GitHub Actions does where the job does not say.
 */
const ShippedJobSchema = Schema.Struct({
  concurrency: Schema.Struct({
    group: Schema.String,
    queue: Schema.optionalKey(Schema.Literals(['max', 'single'])),
  }).pipe(Schema.optionalKey),
  if: Schema.optionalKey(Schema.String),
  needs: Schema.Union([Schema.String, Schema.Array(Schema.String)]).pipe(Schema.optionalKey),
  permissions: Schema.Record(Schema.String, Schema.Literals(['read', 'write'])).pipe(Schema.optionalKey),
  steps: Schema.Array(ShippedStepSchema).pipe(Schema.optionalKey),
  strategy: Schema.Struct({
    'fail-fast': Schema.optionalKey(Schema.Boolean),
  }).pipe(Schema.optionalKey),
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
 * How a job of a run ended: it ran and succeeded, ran and failed (a matrix job where a leg did), was skipped, or was
 * cancelled by itself, as at its time limit, which is no failure to GitHub Actions.
 */
export type JobOutcome = 'cancelled' | 'failure' | 'skipped' | 'success';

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
 * One comparison of a job's `if` with how a job it needs ended: `needs.<job>.result == '<outcome>'`, or `!=`.
 */
const RESULT_COMPARISON = /needs\.(?<name>[\w-]+)\.result (?<operator>==|!=) '(?<text>[^']*)'/gu;

/**
 * A status check function in a job's `if`, which replaces the `success()` GitHub Actions otherwise puts before it.
 */
const STATUS_FUNCTION = /\b(?:always|cancelled|failure|success)\(\)/u;

/**
 * The first use of status check functions the helper reads: the job starts unless a job before it failed or the run was
 * cancelled, also where a job it needs was skipped.
 */
const UNLESS_FAILED = '!failure() && !cancelled()';

/**
 * The second one, read where the first is not there: the job starts however the jobs before it ended, unless the run
 * was cancelled, and names what it needs of each by {@link RESULT_COMPARISON}.
 */
const UNLESS_CANCELLED = '!cancelled()';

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
 * Whether every comparison of a form in a condition holds of the given values by their name; a condition with none
 * passes.
 */
const holdsEveryComparison = (condition: string, comparison: RegExp, values: { readonly [Name in string]: string }) => {
  return pipe(
    condition,
    String.matchAll(comparison),
    Array.fromIterable,
    Array.every(({ groups }) => {
      const value = Option.getOrElse(Record.get(values, groups?.name ?? ''), Function.constant(''));

      return (value === groups?.text) === (groups?.operator === '==');
    }),
  );
};

/**
 * Whether every comparison of an `if` with a plan output holds; one comparing none passes.
 */
export const startsOnOutputs = (condition: string, outputs: PlanOutputs) => {
  return holdsEveryComparison(condition, OUTPUT_COMPARISON, outputs);
};

/**
 * Whether the jobs before a job let it start, by the status check functions of its `if`: none of them failed with
 * {@link UNLESS_FAILED}, they ended in any way with {@link UNLESS_CANCELLED} alone, and all succeeded without one.
 */
const letsStart = (condition: string, before: readonly JobOutcome[]) => {
  if (String.includes(condition, UNLESS_FAILED)) {
    return !Array.contains(before, 'failure');
  }

  if (String.includes(condition, UNLESS_CANCELLED)) {
    return true;
  }

  return Array.every(before, (outcome) => {
    return outcome === 'success';
  });
};

/**
 * Whether a job of the shipped workflow starts, as GitHub Actions decides it from the jobs before it
 * ({@link jobsBefore}) and its `if`. Without a status check function in its `if`, a job starts only where every job
 * before it succeeded, so one failed or skipped job skips it; with `!failure() && !cancelled()` it starts unless one of
 * them failed, also behind a skipped one, and with `!cancelled()` alone whatever they did ({@link letsStart}). Then
 * every comparison of its `if` with a plan output or with the result of a job it needs must hold. The helper reads no
 * other use of a status check function, and no job before the ones before it ended: both are mistakes in the scenario's
 * helper.
 */
export const startedBy = Effect.fn('startedBy')(function* (jobs: ShippedJobs, key: string, { outcomes, outputs }: RunSoFar) {
  const job = yield* shippedJob(jobs, key);
  const condition = job.if ?? '';

  if (STATUS_FUNCTION.test(pipe(condition, String.replaceAll(UNLESS_FAILED, ''), String.replaceAll(UNLESS_CANCELLED, '')))) {
    return yield* Effect.die(`The scenario helper reads no status check function but \`${UNLESS_FAILED}\` and \`${UNLESS_CANCELLED}\`: ${key} has \`${condition}\`.`);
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

  return Boolean.every([letsStart(condition, before), startsOnOutputs(condition, outputs), holdsEveryComparison(condition, RESULT_COMPARISON, outcomes)]);
});

/**
 * A text of the workflow file with each expression replaced by the run's value of it (`github.repository`,
 * `inputs.config`, and what a matrix leg's `matrix.<key>` is). An expression the run has no value for is a mistake in
 * the scenario's helper, which names the text by what it is.
 */
export const filledIn = Effect.fn('filledIn')(function* (what: string, written: string, values: GroupValues) {
  const filled = Array.reduce(Record.toEntries(values), written, (text, [name, value]) => {
    return String.replaceAll(text, `\${{ ${name} }}`, value);
  });

  if (String.includes(filled, EXPRESSION_START)) {
    return yield* Effect.die(`The scenario helper has no value for an expression of the ${what} \`${written}\`.`);
  }

  return filled;
});

/**
 * The concurrency group a job runs in, none for a job that names none: its `concurrency.group`, {@link filledIn}, and
 * whether every job waits there, which GitHub Actions does only where the job says `queue: max`.
 */
export const groupOf = Effect.fn('groupOf')(function* (job: ShippedJob, values: GroupValues) {
  if (Predicate.isUndefined(job.concurrency)) {
    return Option.none<JobGroup>();
  }

  const { group, queue = 'single' } = job.concurrency;
  const name = yield* filledIn('concurrency group', group, values);

  const named: JobGroup = {
    name,
    queue,
  };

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
