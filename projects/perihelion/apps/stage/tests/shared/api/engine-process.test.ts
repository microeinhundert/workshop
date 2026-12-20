import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import type { ProcessAnswer } from '@microeinhundert/test-kit';
import { Array, Effect, Option, Result, Runtime } from 'effect';

import { runEngine } from '#src/shared/api/engine-process.ts';
import { EngineRunFailed } from '#src/shared/model/stage-failures.ts';
import { withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';

/**
 * A run of the editor in a project folder.
 */
const EDITOR_RUN = {
  args: ['/stage/Perihelion.uproject'],
  command: '/engine/UnrealEditor',
  cwd: '/stage',
  title: 'The editor',
};

/**
 * A process that ends with the given exit code.
 */
const endingWith = (exitCode: number) => {
  return (): ProcessAnswer => {
    return {
      exitCode,
      stderr: '',
      stdout: '',
    };
  };
};

layer(NodeServices.layer)('runEngine', (it) => {
  it.effect('runs the program in the project folder, sharing the terminal', () => {
    return Effect.gen(function* () {
      const { processes, result } = yield* withScriptedProcesses(runEngine(EDITOR_RUN));

      assert.isTrue(Result.isSuccess(result));

      assert.deepStrictEqual(
        Array.map(processes, ({ cwd, inheritsTerminal, line }) => {
          return {
            cwd,
            inheritsTerminal,
            line,
          };
        }),
        [
          {
            cwd: Option.some('/stage'),
            inheritsTerminal: true,
            line: '/engine/UnrealEditor /stage/Perihelion.uproject',
          },
        ],
      );
    });
  });

  it.effect("fails with EngineRunFailed, ending the process with the engine's own exit code, where the program does not end with 0", () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(runEngine(EDITOR_RUN), endingWith(3));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, EngineRunFailed);
      assert.strictEqual(failure.message, 'The editor ended with exit code 3');
      assert.strictEqual(failure[Runtime.errorExitCode], 3);
      assert.isFalse(failure[Runtime.errorReported]);
    });
  });
});
