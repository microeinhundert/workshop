import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { pullRequestCheckNames } from '#src/features/workflows/lib/workflow-checks.ts';
import { decodeWorkflow } from '#src/features/workflows/model/workflow.ts';

/**
 * The names of the checks a workflow's text reports on a pull request.
 */
const namesOf = (text: string) => {
  return Effect.map(decodeWorkflow(text), pullRequestCheckNames);
};

describe('The checks a workflow reports on a pull request', () => {
  it.effect('name a job by its `name:`, and by its key where it has none', () => {
    return Effect.gen(function* () {
      const names = yield* namesOf('on:\n  pull_request:\n    branches: [main]\njobs:\n  tasks:\n    name: Tasks\n  check:\n    steps: []\n');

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
});
