import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { overridingFileSystem } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, PlatformError, String } from 'effect';

import { EngineResultUnreadable, RunFilesUnwritable } from '#src/shared/model/stage-failures.ts';
import { CLEAN_RESULT_TEXT, runFilesStem, withCapture, withCaptureFiles, withEngineResult } from '#tests/helpers/agent-runs.ts';
import { asPrinted } from '#tests/helpers/command-runs.ts';
import { runStage } from '#tests/helpers/stage-runs.ts';

/**
 * Runs an effect whose file system cannot make a folder of the checkout's `Saved/Logs`, as where a file stands in its
 * way.
 */
const withLogsUnmakeable = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.updateService(effect, FileSystem.FileSystem, (fileSystem) => {
    return overridingFileSystem(fileSystem, {
      makeDirectory: (path, options) => {
        if (String.includes(path, 'Saved/Logs')) {
          return Effect.fail(
            PlatformError.systemError({
              _tag: 'AlreadyExists',
              description: 'a file stands in the way',
              method: 'makeDirectory',
              module: 'FileSystem',
              pathOrDescriptor: path,
            }),
          );
        }

        return fileSystem.makeDirectory(path, options);
      },
    });
  });
};

layer(NodeServices.layer)('Capture command, where the files of its own run cannot be used', (it) => {
  it.effect('capture fails with EngineResultUnreadable, naming the log, where the game left none where the capture asked', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(['capture'], (effect) => {
        return withCaptureFiles()(withEngineResult(CLEAN_RESULT_TEXT)(effect));
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const stem = yield* runFilesStem(project, 'capture');

      deepStrictEqual(
        failure,
        asPrinted(
          EngineResultUnreadable.make({
            message: `The engine left no readable log ${stem}.log: NotFound: FileSystem.readFile (${stem}.log)`,
          }),
        ),
      );
    });
  });

  it.effect('capture fails with RunFilesUnwritable, naming the folder, before the engine starts, where the folder for its run’s files cannot be made', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const { lines, project, result } = yield* runStage(['capture'], (effect) => {
        return withCapture()(withLogsUnmakeable(effect));
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const runs = path.join(project, 'Saved/Logs/Runs');

      deepStrictEqual(
        failure,
        asPrinted(
          RunFilesUnwritable.make({
            message: `The folder ${runs} for the capture's own log and result file could not be made: AlreadyExists: FileSystem.makeDirectory (${runs}): a file stands in the way`,
          }),
        ),
      );
      deepStrictEqual(Array.filter(lines, String.includes('-AgentCapture=')), []);
    });
  });
});
