import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { Effect, Result } from '@microeinhundert/workspace-checks/effect';
import { NodeServices } from '@microeinhundert/workspace-checks/effect/platform-node';
import { runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';

import { TODO_FREE } from './todo-free.ts';

layer(NodeServices.layer)('todo-free', (it) => {
  it.effect('reports a file below the folder that holds a TODO, and leaves the others alone', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryRepository({
        'docs/notes.md': 'TODO: write the notes',
        'package.json': {
          name: 'acme',
          workspaces: [],
        },
        'src/index.ts': '// TODO: handle errors',
        'src/math.ts': 'export const add = (a: number, b: number) => a + b;',
      });

      const check = Result.getOrThrow(
        TODO_FREE.requireCheck({
          folder: 'src',
        }),
      );

      const run = yield* runCheck(check, root);

      assert.deepStrictEqual(run.newViolations, [
        {
          entry: CheckIdSchema.make('todo-free'),
          fix: 'Do it, or file an issue and remove the TODO.',
          message: 'src/index.ts holds a TODO.',
          subject: 'src/index.ts',
        },
      ]);
    });
  });
});
