import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { decodeWorkflow } from '#src/features/workflows/model/workflow.ts';

describe('decodeWorkflow', () => {
  it.effect('reads a workflow with the YAML 1.2 core schema, its `on` a key and its comments dropped, as far as the checks read it', () => {
    return Effect.gen(function* () {
      const workflow = yield* decodeWorkflow('on:\n  push:\n    branches: [main] # the default branch\njobs:\n  test:\n    steps:\n      - run: npm test\n');

      assert.deepStrictEqual(workflow, {
        jobs: {
          test: {
            steps: [
              {
                run: 'npm test',
              },
            ],
          },
        },
      });
    });
  });

  it.effect('fails on text that is not YAML, and on YAML of another shape', () => {
    return Effect.gen(function* () {
      const notYaml = yield* Effect.flip(decodeWorkflow('on: [push'));
      const numericKey = yield* Effect.flip(decodeWorkflow('jobs:\n  test:\n    steps:\n      - uses: actions/cache/restore@v4\n        with:\n          key: 42\n'));

      assert.deepStrictEqual([notYaml._tag, numericKey._tag], ['EncodingError', 'SchemaError']);
    });
  });
});
