import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Boolean, Function, Option, pipe, Predicate, Record, Result, Schema, String, Tuple } from 'effect';

import type { NamedWorkflow, Permissions, Workflow, WorkflowJob, WorkflowStep } from '#src/features/workflows/model/workflow.ts';

/**
 * A job of a workflow, with the workflow's file name, the job's name and the workflow it belongs to.
 */
interface NamedJob {
  readonly file: string;
  readonly job: WorkflowJob;
  readonly name: string;
  readonly workflow: Workflow;
}

/**
 * Every job of the given workflows, in the order the files and their jobs are given.
 */
const jobsOf = (workflows: readonly NamedWorkflow[]): readonly NamedJob[] => {
  return Array.flatMap(workflows, ([file, workflow]) => {
    return Array.map(Record.toEntries(workflow.jobs), ([name, job]) => {
      return {
        file,
        job,
        name,
        workflow,
      };
    });
  });
};

/**
 * The steps of a job, none for a job that calls a workflow.
 */
const stepsOf = (job: WorkflowJob): readonly WorkflowStep[] => {
  return job.steps ?? [];
};

/**
 * Where a finding is: the workflow's file and the job's name (`ci.yml tasks`).
 */
const jobLabel = ({ file, name }: NamedJob) => {
  return `${file} ${name}`;
};

/**
 * A reference that pins what a job or step uses: another repository's action at a full commit, something of this
 * repository (`./…`, which the commit itself pins), or a Docker image by its digest.
 */
const PINNED_REFERENCES = [/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/u, /^\.\//u, /^docker:\/\/[\w./-]+(?::[\w.-]+)?@sha256:[0-9a-f]{64}$/u];

/**
 * Whether a `uses:` reference is pinned.
 */
const isPinned = (reference: string) => {
  return Array.some(PINNED_REFERENCES, (pinned) => {
    return pinned.test(reference);
  });
};

/**
 * The `uses:` references of a job: the workflow it calls and the action of each step.
 */
const usedReferences = (job: WorkflowJob): readonly string[] => {
  const steps = Array.map(stepsOf(job), (step) => {
    return Option.fromNullishOr(step.uses);
  });

  return Array.getSomes([Option.fromNullishOr(job.uses), ...steps]);
};

/**
 * Every action, reusable workflow and image the workflows use that is not pinned to a full commit (or an image's
 * digest), each as `<file> <job>: <reference>`; a tag or a branch can move to other code after review.
 */
export const unpinnedActions = (workflows: readonly NamedWorkflow[]): readonly string[] => {
  return Array.flatMap(jobsOf(workflows), (named) => {
    return Array.filterMap(usedReferences(named.job), (reference) => {
      if (isPinned(reference)) {
        return Result.failVoid;
      }

      return Result.succeed(`${jobLabel(named)}: ${reference}`);
    });
  });
};

/**
 * The cache steps of a kind (`actions/cache/restore` or `actions/cache/save`) of every job, each with its job.
 */
const cacheSteps = (workflows: readonly NamedWorkflow[], action: 'restore' | 'save'): readonly (readonly [NamedJob, WorkflowStep])[] => {
  return Array.flatMap(jobsOf(workflows), (named) => {
    return Array.filterMap(stepsOf(named.job), (step) => {
      if (!pipe(step.uses ?? '', String.startsWith(`actions/cache/${action}@`))) {
        return Result.failVoid;
      }

      return Result.succeed(Tuple.make(named, step));
    });
  });
};

/**
 * The text of a cache step's input, when it has one.
 */
const textInput = (step: WorkflowStep, input: 'key' | 'restore-keys'): Option.Option<string> => {
  return pipe(
    Option.fromNullishOr(step.with),
    Option.flatMapNullishOr((inputs) => {
      return inputs[input];
    }),
  );
};

/**
 * The keys of a `restore-keys:` input, one prefix per line.
 */
const restorePrefixes = (step: WorkflowStep): readonly string[] => {
  const lines = pipe(textInput(step, 'restore-keys'), Option.map(String.split('\n')), Option.getOrElse(Array.empty<string>));

  return Array.filterMap(lines, (line) => {
    return Result.liftPredicate(String.trim(line), String.isNonEmpty, Function.constVoid);
  });
};

/**
 * Every key a restore step of the workflows asks for that no save step of any workflow writes, each as
 * `<file> <job> key: <key>` or `<file> <job> restore-keys: <prefix>`: a `key:` restores only the same key, a
 * `restore-keys:` line any key it is a prefix of. A restore that nothing saves always misses, silently.
 */
export const unsavedCacheKeys = (workflows: readonly NamedWorkflow[]): readonly string[] => {
  const saved = Array.flatMap(cacheSteps(workflows, 'save'), ([, step]) => {
    return Option.toArray(textInput(step, 'key'));
  });

  return Array.flatMap(cacheSteps(workflows, 'restore'), ([named, step]) => {
    const exact = pipe(
      textInput(step, 'key'),
      Option.filter((key) => {
        return !Array.contains(saved, key);
      }),
      Option.map((key) => {
        return `${jobLabel(named)} key: ${key}`;
      }),
      Option.toArray,
    );

    const prefixes = Array.filterMap(restorePrefixes(step), (prefix) => {
      if (Array.some(saved, String.startsWith(prefix))) {
        return Result.failVoid;
      }

      return Result.succeed(`${jobLabel(named)} restore-keys: ${prefix}`);
    });

    return [...exact, ...prefixes];
  });
};

/**
 * Whether a granted level covers the level a called job asks for: `write` covers `read`, and anything covers `none`.
 */
const coversLevel = (granted: string, asked: string) => {
  return Boolean.some([asked === 'none', granted === asked, granted === 'write']);
};

/**
 * The scopes the asked permissions name that the granted ones do not cover, each as `<scope>: <level>`; a scope the
 * granted permissions do not name is granted `none`.
 */
const uncoveredPermissions = (granted: Permissions, asked: Permissions): readonly string[] => {
  return Array.filterMap(Record.toEntries(asked), ([scope, level]) => {
    const grantedLevel = Option.getOrElse(Record.get(granted, scope), Function.constant('none'));

    if (coversLevel(grantedLevel, level)) {
      return Result.failVoid;
    }

    return Result.succeed(`${scope}: ${level}`);
  });
};

/**
 * The `uses:` reference a job writes to call a workflow of the repository's workflows folder.
 */
const callOf = (file: string) => {
  return `./.github/workflows/${file}`;
};

/**
 * The jobs of the workflows that call the given workflow of the folder (`ci.yml`), each as `<file> <job>`.
 */
export const callingJobs = (workflows: readonly NamedWorkflow[], called: string): readonly string[] => {
  return Array.filterMap(jobsOf(workflows), (named) => {
    if (named.job.uses !== callOf(called)) {
      return Result.failVoid;
    }

    return Result.succeed(jobLabel(named));
  });
};

/**
 * Every permission a job of the given workflow (`ci.yml`) asks for that a job calling it does not grant, each as
 * `<file> <job>: <scope>: <level>`. A called workflow gets no more than its caller grants, so its job would run without
 * the scope it needs. A calling job without a `permissions:` block grants what its workflow grants.
 */
export const ungrantedPermissions = (workflows: readonly NamedWorkflow[], called: string): readonly string[] => {
  const asked = pipe(
    Array.findFirst(workflows, ([file]) => {
      return file === called;
    }),
    Option.map(([, workflow]) => {
      return Array.map(Record.values(workflow.jobs), (job) => {
        return job.permissions ?? {};
      });
    }),
    Option.getOrElse(Array.empty<Permissions>),
  );

  const missing = Array.flatMap(jobsOf(workflows), (named) => {
    if (named.job.uses !== callOf(called)) {
      return [];
    }

    const granted = named.job.permissions ?? named.workflow.permissions ?? {};

    return Array.flatMap(asked, (permissions) => {
      return Array.map(uncoveredPermissions(granted, permissions), (scope) => {
        return `${jobLabel(named)}: ${scope}`;
      });
    });
  });

  return Array.dedupe(missing);
};

/**
 * The tasks a line's `turbo run` command names: the words after `turbo run`, up to its first flag or expression.
 */
const turboTasks = (line: string): readonly string[] => {
  return pipe(
    line,
    String.match(/turbo run (?<tasks>[\w:]+(?: [\w:]+)*)/u),
    Option.flatMapNullishOr((match) => {
      return match.groups?.tasks;
    }),
    Option.map(String.split(' ')),
    Option.getOrElse(Array.empty<string>),
  );
};

/**
 * The checks a line runs: the tasks of its `turbo run` and `boundaries` for its `turbo boundaries`.
 */
const lineChecks = (line: string): readonly string[] => {
  const boundaries = pipe(line, String.match(/\bturbo boundaries\b/u), Option.as('boundaries'), Option.toArray);

  return [...turboTasks(line), ...boundaries];
};

/**
 * The checks every step of a workflow runs, from its `run:` lines.
 */
const workflowChecks = (workflow: Workflow): readonly string[] => {
  return Array.flatMap(Record.values(workflow.jobs), (job) => {
    return Array.flatMap(stepsOf(job), (step) => {
      return Array.flatMap(String.split(step.run ?? '', '\n'), lineChecks);
    });
  });
};

/**
 * The tasks of the root `check` script that CI runs in another form: its test shards run `test:coverage`, which runs
 * every suite `test` does, with the coverage its merge job checks.
 */
const COVERED_BY = LookupTable.make({
  test: 'test:coverage',
});

/**
 * The task CI runs for a task of the root `check` script: the task itself, or the one {@link COVERED_BY} names.
 */
const ciTaskFor = (task: string) => {
  return Option.getOrElse(COVERED_BY.lookup(task), Function.constant(task));
};

/**
 * The checks of the root `check` script (a command line of `turbo run` and `turbo boundaries` commands) that no step
 * of the CI workflow runs, each as CI would run it, so that a check added to `npm run check` is not left out of CI.
 */
export const checksMissingFromCi = (checkScript: string, ci: Workflow): readonly string[] => {
  const checked = pipe(checkScript, String.split('&&'), Array.flatMap(lineChecks), Array.map(ciTaskFor), Array.dedupe);

  return Array.difference(checked, workflowChecks(ci));
};

/**
 * The events that start pull request checks.
 */
const PULL_REQUEST_EVENTS: readonly string[] = ['pull_request', 'pull_request_target'];

/**
 * The filters of a pull request trigger that let a pull request through without a run: one that touches other paths
 * or targets another branch starts none.
 */
const PULL_REQUEST_FILTERS: readonly string[] = ['branches', 'branches-ignore', 'paths', 'paths-ignore'];

/**
 * The activity types a pull request trigger needs for a run on every pull request: its opening and each push to it.
 */
const PULL_REQUEST_TYPES: readonly string[] = ['opened', 'synchronize'];

/**
 * Whether a value is a list of event names.
 */
const isEventList = Schema.is(Schema.Array(Schema.String));

/**
 * The configuration of an event (a trigger with `branches:`, `types:` and the like), key by key; a trigger left empty
 * has none.
 */
const EventConfigurationSchema = Schema.Record(Schema.String, Schema.Unknown);

/**
 * The configuration of an event, decoded.
 */
type EventConfiguration = typeof EventConfigurationSchema.Type;

/**
 * Whether a value is the configuration of an event.
 */
const isEventConfiguration = Schema.is(EventConfigurationSchema);

/**
 * Whether a pull request event's configuration starts a run on every pull request: it has none of the
 * {@link PULL_REQUEST_FILTERS}, and its `types:` (a list or one name) leave out neither of the
 * {@link PULL_REQUEST_TYPES}, where it has any.
 */
const startsRunOnEveryPullRequest = (configuration: EventConfiguration) => {
  const filtered = Array.some(PULL_REQUEST_FILTERS, (filter) => {
    return Record.has(configuration, filter);
  });

  if (filtered) {
    return false;
  }

  const types = Option.getOrElse(Record.get(configuration, 'types'), Function.constUndefined);

  if (Predicate.isUndefined(types)) {
    return true;
  }

  const listed = Predicate.isString(types) ? [types] : types;

  return (
    isEventList(listed) &&
    Array.every(PULL_REQUEST_TYPES, (type) => {
      return Array.contains(listed, type);
    })
  );
};

/**
 * Whether a workflow's `on:` starts a run on every pull request: it names `pull_request` or `pull_request_target` as an
 * event, or one of them in an object, without a filter that skips pull requests.
 */
const triggersEveryPullRequest = ({ on }: Workflow) => {
  if (Predicate.isUndefined(on)) {
    return false;
  }

  if (Predicate.isString(on)) {
    return Array.contains(PULL_REQUEST_EVENTS, on);
  }

  if (isEventList(on)) {
    return Array.some(PULL_REQUEST_EVENTS, (event) => {
      return Array.contains(on, event);
    });
  }

  return Array.some(PULL_REQUEST_EVENTS, (event) => {
    return Option.exists(Record.get(on, event), (configuration) => {
      return !isEventConfiguration(configuration) || startsRunOnEveryPullRequest(configuration);
    });
  });
};

/**
 * Whether a job's check shows up under the same name on every run: it has no expression in its name (a matrix or an
 * input makes the name differ), and it calls no reusable workflow (whose jobs report the check, with the caller's name
 * before theirs).
 */
const reportsFixedName = (job: WorkflowJob) => {
  return Predicate.isUndefined(job.uses) && !pipe(job.name ?? '', String.includes('${{'));
};

/**
 * The names of the checks a workflow's jobs report on every pull request: a job's `name:`, its key where it has none.
 * A workflow that a pull request event triggers only under a filter (`paths`, `branches`, or `types` that leave out
 * `opened` or `synchronize`) reports none, since a pull request may start no run of it; neither does a job whose name
 * holds an expression, or one that calls a reusable workflow, since neither reports its name as written.
 */
export const pullRequestCheckNames = (workflow: Workflow): readonly string[] => {
  if (!triggersEveryPullRequest(workflow)) {
    return [];
  }

  return Array.filterMap(Record.toEntries(workflow.jobs), ([key, job]) => {
    if (!reportsFixedName(job)) {
      return Result.failVoid;
    }

    return Result.succeed(job.name ?? key);
  });
};
