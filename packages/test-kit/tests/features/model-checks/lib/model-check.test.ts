import { NodePath } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { Array, Effect, Option, Ref } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { modelCheckOf } from '#src/features/model-checks/lib/model-check.ts';
import { printing, scriptedSpawner, type StartedProcess } from '#src/shared/lib/scripted-spawner.ts';

layer(NodePath.layer)('The check of a model', (it) => {
  it.effect('runs the checker itself, in the folder of the models, and gives what it found', () => {
    return Effect.gen(function* () {
      const started = yield* Ref.make<readonly StartedProcess[]>([]);
      const check = modelCheckOf('/kit/tests/lib', '../../tooling/models/Lock.tla');

      const spawner = scriptedSpawner(started, () => {
        return printing('No error has been found');
      });

      const run = yield* check('LockNoGuard.cfg').pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));
      const processes = yield* Ref.get(started);

      assert.strictEqual(run.stdout, 'No error has been found');
      assert.deepStrictEqual(
        Array.map(processes, ({ cwd, forceKillAfter, line }) => {
          return {
            cwd,
            forceKillAfter,
            line,
          };
        }),
        [
          {
            cwd: Option.some('/kit/tooling/models'),
            forceKillAfter: PROCESS_GRACE,
            line: 'everystate -config /kit/tooling/models/LockNoGuard.cfg /kit/tooling/models/Lock.tla',
          },
        ],
      );
    });
  });
});
