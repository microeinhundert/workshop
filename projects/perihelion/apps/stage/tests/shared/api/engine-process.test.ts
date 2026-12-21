import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { type ProcessAnswer, signalled, standInSpawner, unobservedExit, unspawnableSpawner } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Function, Option, PlatformError, Runtime } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { runEngine, runEngineWithin } from '#src/shared/api/engine-process.ts';
import { EngineRunFailed, EngineRunSignalled, EngineRunUnfinished } from '#src/shared/model/stage-failures.ts';
import { withScriptedProcesses } from '#tests/helpers/stage-fixtures.ts';

/**
 * A run of the editor in a project folder.
 */
const EDITOR_RUN = {
  args: ['/stage/Perihelion.uproject'],
  command: '/engine/UnrealEditor',
  cwd: '/stage',
  environment: {
    UE_SKIP_UBT_SDK_SETUP: '1',
  },
  title: 'The editor',
};

/**
 * The deadline of the bounded runs, which no scripted program reaches.
 */
const DEADLINE = Duration.minutes(1);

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

layer(NodeServices.layer)('Running an engine program', (it) => {
  it.effect('runs the program in the project folder with the variables it adds to its environment, sharing the terminal, and answers its process id', () => {
    return Effect.gen(function* () {
      const { processes, result } = yield* withScriptedProcesses(runEngine(EDITOR_RUN));

      assertSuccess(result, ChildProcessSpawner.ProcessId(1));

      assert.deepStrictEqual(
        Array.map(processes, ({ cwd, env, inheritsTerminal, line }) => {
          return {
            cwd,
            env,
            inheritsTerminal,
            line,
          };
        }),
        [
          {
            cwd: Option.some('/stage'),
            env: {
              extends: true,
              variables: {
                UE_SKIP_UBT_SDK_SETUP: '1',
              },
            },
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

      deepStrictEqual(
        failure,
        EngineRunFailed.make({
          exitCode: 3,
          message: 'The editor ended with exit code 3',
        }),
      );
      assert.strictEqual(failure[Runtime.errorExitCode], 3);
      assert.isFalse(failure[Runtime.errorReported]);
    });
  });

  it.effect('fails with EngineRunSignalled, naming the run and the signal, where a signal ends the program', () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(runEngine(EDITOR_RUN), Function.constant(signalled('SIGTERM')));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        EngineRunSignalled.make({
          message: 'The editor was ended by SIGTERM.',
          signal: 'SIGTERM',
        }),
      );
    });
  });

  it.effect('fails with EngineRunSignalled naming the likely cause and what to do, where SIGKILL ends the program, as the system ends one when it runs out of memory', () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(runEngine(EDITOR_RUN), Function.constant(signalled('SIGKILL')));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        EngineRunSignalled.make({
          message: 'The editor was ended by SIGKILL, which the system sends to the largest process when it runs out of memory: run it again with no other engine run, build or test beside it.',
          signal: 'SIGKILL',
        }),
      );
    });
  });

  it.effect("fails with EngineRunUnfinished, naming the run and the platform's reason, where the program cannot be started", () => {
    return Effect.gen(function* () {
      const failure = yield* runEngine(EDITOR_RUN).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner), Effect.flip);

      deepStrictEqual(
        failure,
        EngineRunUnfinished.make({
          message: 'The editor could not be run, or its end could not be observed: ChildProcess.spawn failed with NotFound.',
        }),
      );
    });
  });

  it.effect.each([
    {
      error: PlatformError.systemError({
        _tag: 'PermissionDenied',
        description: 'the program is not executable',
        method: 'spawn',
        module: 'ChildProcess',
        pathOrDescriptor: '/engine/UnrealEditor',
      }),
      message: 'The editor could not be run, or its end could not be observed: ChildProcess.spawn failed with PermissionDenied on /engine/UnrealEditor (the program is not executable).',
    },
    {
      error: PlatformError.badArgument({
        description: 'the working folder is no folder',
        method: 'spawn',
        module: 'ChildProcess',
      }),
      message: 'The editor could not be run, or its end could not be observed: ChildProcess.spawn refused its arguments (the working folder is no folder).',
    },
  ])("words the platform's reason from its own fields, $message", ({ error, message }) => {
    return Effect.gen(function* () {
      const refusing = ChildProcessSpawner.make(() => {
        return Effect.fail(error);
      });

      const failure = yield* runEngine(EDITOR_RUN).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, refusing), Effect.flip);

      deepStrictEqual(
        failure,
        EngineRunUnfinished.make({
          message,
        }),
      );
    });
  });

  it.effect('within a deadline, answers the process id of a program that ends with 0 in time', () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(runEngineWithin(EDITOR_RUN, DEADLINE));

      assertSuccess(result, ChildProcessSpawner.ProcessId(1));
    });
  });

  it.effect('within a deadline, fails with EngineRunFailed where the program does not end with 0', () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(runEngineWithin(EDITOR_RUN, DEADLINE), endingWith(6));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        EngineRunFailed.make({
          exitCode: 6,
          message: 'The editor ended with exit code 6',
        }),
      );
    });
  });

  it.effect('within a deadline, fails with EngineRunSignalled, naming the run and the signal, where a signal ends the program', () => {
    return Effect.gen(function* () {
      const { result } = yield* withScriptedProcesses(runEngineWithin(EDITOR_RUN, DEADLINE), Function.constant(signalled('SIGTERM')));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        EngineRunSignalled.make({
          message: 'The editor was ended by SIGTERM.',
          signal: 'SIGTERM',
        }),
      );
    });
  });

  it.effect("within a deadline, fails with EngineRunUnfinished, naming the run and the platform's reason, where the program cannot be started", () => {
    return Effect.gen(function* () {
      const failure = yield* runEngineWithin(EDITOR_RUN, DEADLINE).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner), Effect.flip);

      deepStrictEqual(
        failure,
        EngineRunUnfinished.make({
          message: 'The editor could not be run, or its end could not be observed: ChildProcess.spawn failed with NotFound.',
        }),
      );
    });
  });

  it.effect("within a deadline, fails with EngineRunUnfinished, naming the run and the platform's reason, where the program's end cannot be observed", () => {
    return Effect.gen(function* () {
      const lost = standInSpawner(
        unobservedExit(
          PlatformError.systemError({
            _tag: 'Unknown',
            description: 'the child was lost',
            method: 'exitCode',
            module: 'ChildProcess',
          }),
        ),
      );

      const failure = yield* runEngineWithin(EDITOR_RUN, DEADLINE).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, lost), Effect.flip);

      deepStrictEqual(
        failure,
        EngineRunUnfinished.make({
          message: 'The editor could not be run, or its end could not be observed: ChildProcess.exitCode failed with Unknown (the child was lost).',
        }),
      );
    });
  });
});
