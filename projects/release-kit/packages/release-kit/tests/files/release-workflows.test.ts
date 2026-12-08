import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Option, Order, pipe, Predicate, Result, String, Tuple } from 'effect';

import { repositoryFile } from '#tests/helpers/repository-plan.ts';
import { coversLevel, grantedLevel, jobsPermissions, keysIn, type Permission, valueOf, workflowPermissions, workflowText } from '#tests/helpers/repository-workflows.ts';

/**
 * The line by which a thin workflow calls the reusable workflow of this repository.
 */
const CALLS_RELEASE_KIT = '    uses: ./.github/workflows/release-kit.yml';

/**
 * The inputs of the reusable workflow a thin workflow sets itself rather than passing a manual run's through.
 */
const OWN_INPUTS = ['config', 'setup'];

/**
 * The value a thin workflow passes a manual run's input through as: the input itself, `false` where a push left
 * `dry-run` unset.
 */
const passedThrough = (name: string) => {
  if (name !== 'dry-run') {
    return `\${{ inputs.${name} }}`;
  }

  return `\${{ inputs.dry-run || false }}`;
};

/**
 * A thin workflow: its file name and text.
 */
type ThinWorkflow = readonly [name: string, text: string];

/**
 * Every workflow of the repository that calls the reusable workflow, each with its file name and text.
 */
const thinWorkflows = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* repositoryFile('.github/workflows');
  const names = yield* fileSystem.readDirectory(folder);

  const texts = yield* pipe(
    names,
    Array.filter(String.endsWith('.yml')),
    Array.sort(Order.String),
    Effect.forEach(
      (name) => {
        return Effect.map(workflowText(name), (text): ThinWorkflow => {
          return Tuple.make(name, text);
        });
      },
      {
        concurrency: 1,
      },
    ),
  );

  return Array.filter(texts, ([, text]) => {
    return pipe(text, String.split('\n'), Array.contains(CALLS_RELEASE_KIT));
  });
});

/**
 * The problems of a thin workflow's inputs: the manual-run inputs it declares are not the reusable workflow's, it
 * passes no config or an input the reusable workflow does not take, or it does not pass a manual run's input through.
 */
const inputProblems = (manual: readonly string[]) => {
  return ([name, text]: ThinWorkflow): readonly string[] => {
    const declared = keysIn(text, '    inputs:', 4);
    const passed = keysIn(text, '    with:', 4);
    const sameDeclared = pipe(Array.difference(manual, declared), Array.union(Array.difference(declared, manual)), Array.isReadonlyArrayEmpty);

    const notThrough = Array.filterMap(manual, (input) => {
      if (Option.contains(valueOf(text, 6, input), passedThrough(input))) {
        return Result.failVoid;
      }

      return Result.succeed(`${name}: ${input} is not passed through`);
    });

    const unknown = Array.map(Array.difference(passed, [...manual, ...OWN_INPUTS]), (input) => {
      return `${name}: passes ${input}, which the reusable workflow does not take`;
    });

    return [...(sameDeclared ? [] : [`${name}: declares ${Array.join(declared, ', ')}`]), ...(Array.contains(passed, 'config') ? [] : [`${name}: passes no config`]), ...unknown, ...notThrough];
  };
};

/**
 * The problems of a thin workflow's call: its config does not exist, it holds more than one job, it does not inherit
 * the secrets, or it runs steps of its own.
 */
const callProblems = Effect.fnUntraced(function* ([name, text]: ThinWorkflow) {
  const fileSystem = yield* FileSystem.FileSystem;

  const exists = yield* Option.match(valueOf(text, 6, 'config'), {
    onNone: () => {
      return Effect.succeed(false);
    },
    onSome: (file) => {
      return Effect.flatMap(repositoryFile(file), fileSystem.exists);
    },
  });

  const ownSteps = String.includes(text, '    steps:') || String.includes(text, '    runs-on:');

  return [
    ...(exists ? [] : [`${name}: its config does not exist`]),
    ...(Predicate.isTupleOf(keysIn(text, 'jobs:', 0), 1) ? [] : [`${name}: holds more than one job`]),
    ...(Option.contains(valueOf(text, 4, 'secrets'), 'inherit') ? [] : [`${name}: does not inherit the secrets`]),
    ...(ownSteps ? [`${name}: runs steps of its own`] : []),
  ];
});

/**
 * The permissions a thin workflow's ceiling lacks of those the reusable workflow's jobs ask for.
 */
const missingPermissions = (asked: readonly Permission[]) => {
  return ([name, text]: ThinWorkflow): readonly string[] => {
    const granted = workflowPermissions(text);

    return Array.filterMap(asked, ([scope, level]) => {
      if (coversLevel(grantedLevel(granted, scope), level)) {
        return Result.failVoid;
      }

      return Result.succeed(`${name}: ${scope}: ${level}`);
    });
  };
};

layer(NodeServices.layer)('The thin release workflows', (it) => {
  it.effect("include release-kit's own, which releases release-kit's configuration and builds the workspace first", () => {
    return Effect.gen(function* () {
      const thin = yield* thinWorkflows;
      const own = yield* workflowText('release-kit-release.yml');

      assert.include(Array.map(thin, Tuple.get(0)), 'release-kit-release.yml');
      assert.deepStrictEqual(valueOf(own, 6, 'config'), Option.some('projects/release-kit/packages/release-kit/release.config.ts'));
      assert.deepStrictEqual(valueOf(own, 6, 'setup'), Option.some('npx turbo run build --filter=@microeinhundert/release-kit'));
    });
  });

  it.effect('run on a push to main and on a manual run, never on a pull request', () => {
    return Effect.gen(function* () {
      const thin = yield* thinWorkflows;

      const triggers = Array.map(thin, ([name, text]) => {
        return Tuple.make(name, keysIn(text, 'on:', 0), valueOf(text, 4, 'branches'));
      });

      const expected = Array.map(thin, ([name]) => {
        return Tuple.make(name, ['push', 'workflow_dispatch'], Option.some('[main]'));
      });

      assert.isNotEmpty(thin);
      assert.deepStrictEqual(triggers, expected);
    });
  });

  it.effect('take every manual-run input of the reusable workflow and pass each through, setting only the config and setup themselves', () => {
    return Effect.gen(function* () {
      const reusable = yield* workflowText('release-kit.yml');
      const thin = yield* thinWorkflows;
      const manual = Array.difference(keysIn(reusable, '    inputs:', 4), OWN_INPUTS);

      assert.isNotEmpty(manual);
      assert.deepStrictEqual(Array.flatMap(thin, inputProblems(manual)), []);
    });
  });

  it.effect('name a release configuration that exists, and hold only the one job that calls the reusable workflow with the secrets inherited', () => {
    return Effect.gen(function* () {
      const thin = yield* thinWorkflows;

      const problems = yield* Effect.forEach(thin, callProblems, {
        concurrency: 1,
      });

      assert.deepStrictEqual(Array.flatten(problems), []);
    });
  });

  it.effect('grant at their top every permission a job of the reusable workflow asks for, the ceiling of the called jobs', () => {
    return Effect.gen(function* () {
      const reusable = yield* workflowText('release-kit.yml');
      const thin = yield* thinWorkflows;
      const asked = Array.dedupe(jobsPermissions(reusable));

      assert.isNotEmpty(asked);
      assert.deepStrictEqual(Array.flatMap(thin, missingPermissions(asked)), []);
    });
  });
});
