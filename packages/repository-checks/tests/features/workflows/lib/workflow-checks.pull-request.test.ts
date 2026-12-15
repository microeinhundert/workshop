import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { pullRequestCheckNames } from '#src/features/workflows/lib/workflow-checks.ts';
import { decodeWorkflow } from '#src/features/workflows/model/workflow.ts';

/**
 * The name of a job of a matrix, which holds an expression.
 */
const MATRIX_JOB_NAME = `Test (\${{ matrix.shard }}/4)`;

/**
 * The names of the checks a workflow's text reports on a pull request.
 */
const namesOf = (text: string) => {
  return Effect.map(decodeWorkflow(text), pullRequestCheckNames);
};

describe('The checks a workflow reports on a pull request', () => {
  it.effect('name a job by its `name:`, and by its key where it has none', () => {
    return Effect.gen(function* () {
      const names = yield* namesOf('on:\n  pull_request:\njobs:\n  tasks:\n    name: Tasks\n  check:\n    steps: []\n');

      assert.deepStrictEqual(names, ['Tasks', 'check']);
    });
  });

  it.effect('read the event as a name, a list or an object, and count pull_request_target', () => {
    return Effect.gen(function* () {
      const name = yield* namesOf('on: pull_request\njobs:\n  a: {}\n');
      const list = yield* namesOf('on: [push, pull_request_target]\njobs:\n  a: {}\n');
      const object = yield* namesOf('on:\n  pull_request_target: {}\njobs:\n  a: {}\n');

      assert.deepStrictEqual([name, list, object], [['a'], ['a'], ['a']]);
    });
  });

  it.effect('report nothing for a workflow no pull request event triggers, or that names no event', () => {
    return Effect.gen(function* () {
      const object = yield* namesOf('on:\n  push: {}\njobs:\n  a: {}\n');
      const name = yield* namesOf('on: push\njobs:\n  a: {}\n');
      const none = yield* namesOf('jobs:\n  a: {}\n');

      assert.deepStrictEqual([object, name, none], [[], [], []]);
    });
  });

  it.effect('report nothing for a workflow whose pull request trigger filters by paths or branches, since a pull request may start no run', () => {
    return Effect.gen(function* () {
      const paths = yield* namesOf('on:\n  pull_request:\n    paths: [src/**]\njobs:\n  a: {}\n');
      const pathsIgnore = yield* namesOf('on:\n  pull_request:\n    paths-ignore: [docs/**]\njobs:\n  a: {}\n');
      const branches = yield* namesOf('on:\n  pull_request:\n    branches: [main]\njobs:\n  a: {}\n');
      const branchesIgnore = yield* namesOf('on:\n  pull_request_target:\n    branches-ignore: [wip]\njobs:\n  a: {}\n');

      assert.deepStrictEqual([paths, pathsIgnore, branches, branchesIgnore], [[], [], [], []]);
    });
  });

  it.effect('count a workflow another of its pull request triggers runs on every pull request, filtered or not', () => {
    return Effect.gen(function* () {
      const names = yield* namesOf('on:\n  pull_request:\n    paths: [src/**]\n  pull_request_target:\njobs:\n  a: {}\n');

      assert.deepStrictEqual(names, ['a']);
    });
  });

  it.effect('count a trigger whose types hold opened and synchronize, and report nothing for types that leave one out', () => {
    return Effect.gen(function* () {
      const both = yield* namesOf('on:\n  pull_request:\n    types: [opened, reopened, synchronize]\njobs:\n  a: {}\n');
      const noOpened = yield* namesOf('on:\n  pull_request:\n    types: [synchronize]\njobs:\n  a: {}\n');
      const noSynchronize = yield* namesOf('on:\n  pull_request_target:\n    types: [opened, labeled]\njobs:\n  a: {}\n');
      const single = yield* namesOf('on:\n  pull_request:\n    types: labeled\njobs:\n  a: {}\n');

      assert.deepStrictEqual([both, noOpened, noSynchronize, single], [['a'], [], [], []]);
    });
  });

  it.effect('leave out a job whose name holds an expression, which reports a different name on each run', () => {
    return Effect.gen(function* () {
      const names = yield* namesOf(`on: pull_request\njobs:\n  test:\n    name: ${MATRIX_JOB_NAME}\n  tasks:\n    name: Tasks\n`);

      assert.deepStrictEqual(names, ['Tasks']);
    });
  });

  it.effect('leave out a job that calls a reusable workflow, whose checks are named with the caller before them', () => {
    return Effect.gen(function* () {
      const names = yield* namesOf('on: pull_request\njobs:\n  call:\n    name: Called\n    uses: ./.github/workflows/ci.yml\n  plain:\n    name: Plain\n');

      assert.deepStrictEqual(names, ['Plain']);
    });
  });
});
