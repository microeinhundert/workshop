import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Order, Path, pipe, Schema, String } from 'effect';

import { StageProject } from '#src/shared/api/stage-project.ts';
import { runFilesStem, withCapture } from '#tests/helpers/agent-runs.ts';
import { type EngineWrites, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * The result file of a clean run with the markers the engine lists in it, which its log holds as well.
 */
const MARKED_RESULT = unindent`
  {
   "schema": 1,
   "reason": "ok",
   "log": {"errors": 0, "warnings": 0, "errors_by_category": {}, "warnings_by_category": {}, "first_errors": []},
   "fallbacks": {},
   "markers": [{"kind": "CONFIG", "rest": "{}", "t_ms": 12}]
  }
`;

/**
 * Reads back a result file as the JSON it is.
 */
const decodeResultFile = Schema.decodeEffect(Schema.fromJsonString(Schema.JsonObject));

/**
 * The files of an earlier run, the n-th of a day in 1969, of one kind or the other in turn.
 */
const earlierRun = (index: number) => {
  const minute = String.padStart(`${index}`, 2, '0');
  const kind = index % 2 === 0 ? 'capture' : 'generator';

  return [`${kind}-1969.12.31-10.${minute}.00-${index + 1}.log`, `${kind}-1969.12.31-10.${minute}.00-${index + 1}.result.json`];
};

/**
 * A capture in a project whose folder of run files holds the given files already.
 */
const captureAfter = (files: readonly string[]): EngineWrites => {
  return Effect.fnUntraced(function* (effect) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const { runFiles } = yield* StageProject;

    yield* fileSystem.makeDirectory(runFiles, {
      recursive: true,
    });
    yield* Effect.forEach(
      files,
      (file) => {
        return fileSystem.writeFileString(path.join(runFiles, file), '');
      },
      {
        concurrency: 'unbounded',
        discard: true,
      },
    );

    return yield* withCapture()(effect);
  });
};

/**
 * The names of the files in a project's folder of run files, sorted.
 */
const runFilesIn = Effect.fnUntraced(function* (project: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = yield* fileSystem.readDirectory(path.join(project, 'Saved/Logs/Runs'));

  return Array.sort(files, Order.String);
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Capture command run files', (it) => {
  it.effect('capture leaves the files of the last fifty runs, its own among them, of whatever kind, and removes the log and result file of every older one', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const earlier = Array.makeBy(52, earlierRun);
      const { project, result } = yield* runStage(['capture'], captureAfter(Array.flatten(earlier)));
      const left = yield* runFilesIn(project);
      const stem = yield* runFilesStem(project, 'capture');
      const own = path.basename(stem);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(left, pipe(earlier, Array.drop(3), Array.flatten, Array.appendAll([`${own}.log`, `${own}.result.json`]), Array.sort(Order.String)));
    });
  });

  it.effect('capture leaves a file that no run of a command wrote where it is, however many runs are there', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const earlier = Array.makeBy(55, earlierRun);
      const { project, result } = yield* runStage(['capture'], captureAfter(['a-note.txt', ...Array.flatten(earlier)]));
      const left = yield* runFilesIn(project);
      const stem = yield* runFilesStem(project, 'capture');
      const own = path.basename(stem);

      assertSuccess(result, undefined);
      // The note counts for no run: the capture's own and the last 49 before it stay beside it.
      assert.deepStrictEqual(left, pipe(earlier, Array.drop(6), Array.flatten, Array.appendAll([`${own}.log`, `${own}.result.json`, 'a-note.txt']), Array.sort(Order.String)));
    });
  });

  it.effect('capture takes the markers out of its run’s result file once it has read it, since the run’s log holds them, and leaves the rest as the engine wrote it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const { project, result } = yield* runStage(
        ['capture'],
        withCapture({
          result: MARKED_RESULT,
        }),
      );

      const stem = yield* runFilesStem(project, 'capture');
      const text = yield* fileSystem.readFileString(`${stem}.result.json`);
      const left = yield* decodeResultFile(text);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(left, {
        fallbacks: {},
        log: {
          errors: 0,
          errors_by_category: {},
          first_errors: [],
          warnings: 0,
          warnings_by_category: {},
        },
        reason: 'ok',
        schema: 1,
      });
    });
  });

  it.effect('capture leaves a result file that is no result as the engine wrote it, since the failure names it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const unreadable = '{"schema": 1, "reason": "ok", "markers": []}';

      const { project, result } = yield* runStage(
        ['capture'],
        withCapture({
          result: unreadable,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const stem = yield* runFilesStem(project, 'capture');
      const text = yield* fileSystem.readFileString(`${stem}.result.json`);

      assert.include(failure.message, `The engine left no readable result file ${stem}.result.json: `);
      assert.strictEqual(text, unreadable);
    });
  });
});
