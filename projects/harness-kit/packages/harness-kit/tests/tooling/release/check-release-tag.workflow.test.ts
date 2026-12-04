import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Boolean, Effect, Function, Option, pipe, Result, String, Tuple } from 'effect';

import { job, rootCheckScript, workflowText, workflowTexts } from '#tests/helpers/repository-workflows.ts';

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
 * An action a step uses: a reference to another repository's action, pinned to a full commit, or this repository's own
 * workflow.
 */
const PINNED_ACTION = /^(?:[\w.-]+\/[\w./-]+@[0-9a-f]{40}|\.\/\.github\/workflows\/[\w.-]+\.yml)$/u;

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
 * The named groups of a regular expression's match on a line, when it matches.
 */
const lineGroups = (line: string, pattern: RegExp) => {
  return pipe(
    line,
    String.match(pattern),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
  );
};

/**
 * The names of a workflow's jobs, in the order it declares them.
 */
const jobNames = (workflow: string): readonly string[] => {
  const jobs = pipe(workflow, String.split('\njobs:\n'), Array.get(1), Option.getOrElse(Function.constant('')));

  return Array.flatMap(String.split(jobs, '\n'), (line) => {
    return pipe(
      lineGroups(line, /^ {2}(?<name>[\w-]+):$/u),
      Option.flatMapNullishOr(({ name }) => {
        return name;
      }),
      Option.toArray,
    );
  });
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

layer(NodeServices.layer)('The harness-kit release workflow', (it) => {
  it.effect('runs on a push to main that touches the changesets, the kit’s manifest or the workflow itself, and no other workflow releases the kit', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');
      const workflows = yield* workflowTexts();

      const others = Array.filterMap(workflows, ([file, text]) => {
        if (file === 'harness-kit-release.yml' || !pipe(text, String.includes('harness-kit@'))) {
          return Result.failVoid;
        }

        return Result.succeed(file);
      });

      assert.include(release, 'branches: [main]');
      assert.include(release, "paths: ['.changeset/**', '.github/workflows/harness-kit-release.yml', 'projects/harness-kit/packages/harness-kit/package.json']");
      assert.notInclude(release, 'tags:');
      assert.deepStrictEqual(others, []);
    });
  });

  it.effect('verifies the commit with the CI workflow and checks the tag against the package version before it packs', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');
      const pack = job(release, 'package');

      assert.include(job(release, 'ci-run'), 'uses: ./.github/workflows/push-run.yml');
      assert.include(job(release, 'ci-run'), 'workflow: ci.yml');
      assert.include(job(release, 'verify'), 'uses: ./.github/workflows/ci.yml');
      assert.include(job(release, 'verify'), "needs.ci-run.outputs.conclusion != 'success'");
      assert.include(pipe(pack, String.split('npm pack'), Array.headNonEmpty), 'check-release-tag.ts');
      assert.include(pack, 'npm publish --dry-run');
    });
  });

  it.effect('runs as a dry run, everything but the version pull request and the publish, by hand, and never for a pull request', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');

      assert.include(release, '\n  workflow_dispatch:\n');
      assert.notInclude(release, 'pull_request:');
      assert.include(job(release, 'ci-run'), "if: needs.plan.outputs.release == 'true' || github.event_name == 'workflow_dispatch'");
      assert.include(job(release, 'verify'), "if: (needs.plan.outputs.release == 'true' || github.event_name == 'workflow_dispatch') && ");
      assert.match(job(release, 'package'), /if: \$\{\{ !failure\(\) && !cancelled\(\) && \(needs\.plan\.outputs\.release == 'true' \|\| github\.event_name == 'workflow_dispatch'\) \}\}/u);
    });
  });

  it.effect('grants no permission at the top and pins every action it uses to a full commit', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');

      const unpinned = Array.filter(usedActions(release), (action) => {
        return !PINNED_ACTION.test(action);
      });

      assert.include(release, '\npermissions: {}\n');
      assert.isNotEmpty(usedActions(release));
      assert.deepStrictEqual(unpinned, []);
    });
  });

  it.effect('and every other workflow that calls CI grant every permission CI’s jobs ask for, since a workflow CI is called from gives it no more than it grants', () => {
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

      assert.include(Array.map(callers, Tuple.get(0)), 'harness-kit-release.yml verify');
      assert.deepStrictEqual(Array.dedupe(missing), []);
    });
  });

  it.effect('and CI run every task the root `check` script runs, the root format check included, and its suites with coverage', () => {
    return Effect.gen(function* () {
      const check = yield* rootCheckScript;
      const ci = yield* workflowText('ci.yml');

      const checked = Array.map(turboTasks(check), ciTaskFor);
      const run = Array.flatMap(String.split(ci, '\n'), turboTasks);

      assert.include(checked, 'fmt:root:check');
      assert.deepStrictEqual(Array.difference(checked, run), []);
    });
  });

  it.effect('and every other workflow restore only cache keys a workflow saves', () => {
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
});
