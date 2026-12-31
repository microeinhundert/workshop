import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { STAGE_PORT_VARIABLE } from '@microeinhundert/perihelion-stage-files';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect } from 'effect';

import { ScoreUnplaced } from '#src/features/served-folder/model/served-folder-failures.ts';
import { withCapture } from '#tests/helpers/agent-runs.ts';
import { scoredFolder } from '#tests/helpers/served-folders.ts';
import { lastLine, runStage } from '#tests/helpers/stage-runs.ts';

layer(NodeServices.layer)('Capture command score', (it) => {
  it.effect('capture shows a Score of a served folder with --score, at any second the longest Show has', () => {
    return Effect.gen(function* () {
      const { folder, music, score, track } = yield* scoredFolder;
      const { lines, processes } = yield* runStage(['capture', '--serve', folder, '--score', 'nightdrive', '--time', '240'], withCapture());
      const { env } = yield* Effect.fromOption(Array.last(processes));

      assert.include(lastLine(lines), `-PerihelionTrack=${track} -PerihelionMusic=${music} -PerihelionScore=${score} -PerihelionTime=240 -PerihelionPaused`);
      assert.property(env.variables, STAGE_PORT_VARIABLE);
    });
  });

  it.effect('capture tells the stage of no folder and no Score where it shows the built-in Show', () => {
    return Effect.gen(function* () {
      const { lines, processes } = yield* runStage(['capture', '--time', '40'], withCapture());
      const { env } = yield* Effect.fromOption(Array.last(processes));

      assert.notInclude(lastLine(lines), '-PerihelionTrack=');
      assert.notProperty(env.variables, STAGE_PORT_VARIABLE);
    });
  });

  it.effect.each([
    {
      args: ['--score', 'nightdrive'],
      message: 'A capture of a Score needs both --serve, the folder it lies in, and --score, its name there.',
    },
    {
      args: ['--time', '90.5'],
      message: 'The built-in Show has 90 seconds, and --time asks for 90.5: give the --score of a longer one.',
    },
  ])('capture fails with ScoreUnplaced for $args, before anything runs', ({ args, message }) => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['capture', ...args]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ScoreUnplaced.make({
          message,
        }),
      );
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('capture takes no --request beside a --score', () => {
    return Effect.gen(function* () {
      const { folder } = yield* scoredFolder;

      const requests = yield* temporaryDirectory({
        'request.json': '{}',
      });

      const { lines, result } = yield* runStage(['capture', '--serve', folder, '--score', 'nightdrive', '--request', `${requests}/request.json`]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.include(failure.message, 'leave out --score');
      assert.deepStrictEqual(lines, []);
    });
  });
});
