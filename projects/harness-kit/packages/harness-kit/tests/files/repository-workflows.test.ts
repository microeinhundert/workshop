import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Boolean, Effect, Function, Option, pipe, Result, String, Tuple } from 'effect';

import { job, jobNames, lineGroups, rootCheckScript, workflowText, workflowTexts } from '#tests/helpers/repository-workflows.ts';

/**
 * The tasks a line's `turbo run` command names: the words after `turbo run`, up to its first flag or expression.
 */
const turboTasks = (line: string): readonly string[] => {
  return pipe(
    line,
    String.match(/turbo run (?<tasks>(?:[\w:]+ ?)+)/u),
    Option.flatMapNullishOr((match) => {
      return match.groups?.tasks;
    }),
    Option.map(String.split(' ')),
    Option.getOrElse(Array.empty<string>),
    Array.filter(String.isNonEmpty),
  );
};

/**
 * The tasks of the root `check` script that a CI task runs in their place: CI's test shards run `test:coverage`, which
 * runs every suite `test` does, with the coverage its merge job checks.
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
 * An action a step uses: a reference to another repository's action, pinned to a full commit, this repository's own
 * workflow, or a container image at its version.
 */
const PINNED_ACTION = /^(?:[\w.-]+\/[\w./-]+@[0-9a-f]{40}|\.\/\.github\/workflows\/[\w.-]+\.yml|docker:\/\/[\w./-]+:\d[\w.-]*)$/u;

/**
 * Every action or reusable workflow a workflow's jobs and steps use.
 */
const usedActions = (workflow: string) => {
  const actions = Array.map(String.split(workflow, '\n'), (line) => {
    return pipe(
      line,
      String.match(/^\s*(?:- )?uses: (?<action>\S+)/u),
      Option.flatMapNullishOr((match) => {
        return match.groups?.action;
      }),
    );
  });

  return Array.getSomes(actions);
};

/**
 * A scope a workflow job's `permissions:` block names, with the level it grants or asks for.
 */
type Permission = readonly [scope: string, level: string];

/**
 * Whether a granted level covers the level a called job asks for: `write` covers `read`, and anything covers `none`.
 */
const coversLevel = (granted: string, asked: string) => {
  return Boolean.some([asked === 'none', granted === asked, granted === 'write']);
};

/**
 * The scopes a job's `permissions:` block names, each with its level.
 */
const jobPermissions = (jobText: string): readonly Permission[] => {
  const block = pipe(jobText, String.split('\n    permissions:\n'), Array.get(1), Option.getOrElse(Function.constant('')));

  return pipe(
    String.split(block, '\n'),
    Array.takeWhile(String.startsWith('      ')),
    Array.flatMap((line) => {
      return pipe(
        lineGroups(line, /^ {6}(?<scope>[\w-]+): (?<level>\w+)$/u),
        Option.map(({ level = '', scope = '' }) => {
          return Tuple.make(scope, level);
        }),
        Option.toArray,
      );
    }),
  );
};

/**
 * The level a job's permissions grant a scope, `none` when they do not name it.
 */
const grantedLevel = (granted: readonly Permission[], scope: string) => {
  return pipe(
    Array.findFirst(granted, ([grantedScope]) => {
      return grantedScope === scope;
    }),
    Option.match({
      onNone: Function.constant('none'),
      onSome: Tuple.get(1),
    }),
  );
};

/**
 * The `key:` and `restore-keys:` values of the workflow's steps that use the given cache action, each with its field.
 */
const cacheKeys = (workflow: string, action: 'restore' | 'save'): readonly (readonly [field: string, key: string])[] => {
  const steps = Array.filter(String.split(workflow, /\n {6}- /u), String.includes(`uses: actions/cache/${action}@`));

  return Array.flatMap(steps, (step) => {
    return Array.flatMap(String.split(step, '\n'), (line) => {
      return pipe(
        lineGroups(line, /^\s+(?<field>key|restore-keys): (?<key>.+)$/u),
        Option.map(({ field = '', key = '' }) => {
          return Tuple.make(field, key);
        }),
        Option.toArray,
      );
    });
  });
};

/**
 * Whether a key some step saves answers a restore step's `key:` (the same key) or `restore-keys:` (a prefix of it).
 */
const restoresSavedKey = (saved: readonly string[], field: string, key: string) => {
  if (field !== 'key') {
    return Array.some(saved, String.startsWith(key));
  }

  return Array.contains(saved, key);
};

/**
 * The jobs a job's `needs:` names, written as one name or as a list.
 */
const jobNeeds = (jobText: string): readonly string[] => {
  return pipe(
    lineGroups(jobText, /\n {4}needs: \[?(?<needs>[\w, -]+)\]?\n/u),
    Option.flatMapNullishOr(({ needs }) => {
      return needs;
    }),
    Option.map(String.split(',')),
    Option.getOrElse(Array.empty<string>),
    Array.map(String.trim),
  );
};

/**
 * The jobs a job runs after, directly or through the jobs it needs.
 */
const jobAncestors = (workflow: string, name: string): readonly string[] => {
  const needs = jobNeeds(job(workflow, name));

  return Array.dedupe([
    ...needs,
    ...Array.flatMap(needs, (need) => {
      return jobAncestors(workflow, need);
    }),
  ]);
};

/**
 * Whether a job is skipped when the push run of the workflow it stands in for already succeeded for the commit.
 */
const skippedOnReuse = (jobText: string) => {
  return String.includes(jobText, ".outputs.conclusion != 'success'");
};

/**
 * Whether a job runs after a job that is skipped when an earlier run already succeeded.
 */
const followsSkippedJob = (workflow: string, name: string) => {
  return Array.some(jobAncestors(workflow, name), (ancestor) => {
    return skippedOnReuse(job(workflow, ancestor));
  });
};

/**
 * The jobs of a workflow that run after a job skipped for an earlier successful run, named with their workflow.
 */
const reuseFollowers = ([file, workflow]: readonly [file: string, workflow: string]) => {
  return Array.filterMap(jobNames(workflow), (name) => {
    if (!followsSkippedJob(workflow, name)) {
      return Result.failVoid;
    }

    return Result.succeed(Tuple.make(`${file} ${name}`, job(workflow, name)));
  });
};

/**
 * The condition that keeps a job from being skipped after a skipped job: it checks the status itself.
 */
const STATUS_CHECK = 'if: ${{ !failure() && !cancelled()';

layer(NodeServices.layer)("The repository's workflows", (it) => {
  it.effect('pin every action they use to a full commit, and a container image to its version', () => {
    return Effect.gen(function* () {
      const workflows = yield* workflowTexts();

      const unpinned = Array.flatMap(workflows, ([file, text]) => {
        return Array.filterMap(usedActions(text), (action) => {
          if (PINNED_ACTION.test(action)) {
            return Result.failVoid;
          }

          return Result.succeed(`${file}: ${action}`);
        });
      });

      assert.isNotEmpty(workflows);
      assert.deepStrictEqual(unpinned, []);
    });
  });

  it.effect('that call CI grant every permission CI’s jobs ask for, since a workflow CI is called from gives it no more than it grants', () => {
    return Effect.gen(function* () {
      const workflows = yield* workflowTexts();
      const ci = yield* workflowText('ci.yml');

      const asked = Array.flatMap(jobNames(ci), (name) => {
        return jobPermissions(job(ci, name));
      });

      const callers = Array.flatMap(workflows, ([file, text]) => {
        return Array.filterMap(jobNames(text), (name) => {
          const callerJob = job(text, name);

          if (!pipe(callerJob, String.includes('uses: ./.github/workflows/ci.yml'))) {
            return Result.failVoid;
          }

          return Result.succeed(Tuple.make(`${file} ${name}`, jobPermissions(callerJob)));
        });
      });

      const missing = Array.flatMap(callers, ([caller, granted]) => {
        return Array.filterMap(asked, ([scope, level]) => {
          if (coversLevel(grantedLevel(granted, scope), level)) {
            return Result.failVoid;
          }

          return Result.succeed(`${caller}: ${scope}: ${level}`);
        });
      });

      assert.isNotEmpty(callers);
      assert.deepStrictEqual(Array.dedupe(missing), []);
    });
  });

  it.effect('include a CI that runs every task the root `check` script runs, the root format check included, and its suites with coverage', () => {
    return Effect.gen(function* () {
      const check = yield* rootCheckScript;
      const ci = yield* workflowText('ci.yml');

      const checked = Array.map(turboTasks(check), ciTaskFor);
      const run = Array.flatMap(String.split(ci, '\n'), turboTasks);

      assert.include(checked, 'fmt:root:check');
      assert.deepStrictEqual(Array.difference(checked, run), []);
    });
  });

  it.effect('restore only cache keys a workflow saves', () => {
    return Effect.gen(function* () {
      const workflows = yield* workflowTexts();

      const saved = Array.flatMap(workflows, ([, text]) => {
        return Array.map(cacheKeys(text, 'save'), Tuple.get(1));
      });

      const unmatched = Array.flatMap(workflows, ([file, text]) => {
        return Array.filterMap(cacheKeys(text, 'restore'), ([field, key]) => {
          if (restoresSavedKey(saved, field, key)) {
            return Result.failVoid;
          }

          return Result.succeed(`${file} ${field}: ${key}`);
        });
      });

      assert.isNotEmpty(saved);
      assert.deepStrictEqual(unmatched, []);
    });
  });

  it.effect('run each job that follows a verification skipped for an earlier successful run, since GitHub skips a job after a skipped one unless its condition checks the status itself', () => {
    return Effect.gen(function* () {
      const workflows = yield* workflowTexts();

      const followers = Array.flatMap(workflows, reuseFollowers);

      const unchecked = Array.filterMap(followers, ([follower, followerJob]) => {
        if (String.includes(followerJob, STATUS_CHECK)) {
          return Result.failVoid;
        }

        return Result.succeed(follower);
      });

      assert.isNotEmpty(followers);
      assert.deepStrictEqual(unchecked, []);
    });
  });
});
