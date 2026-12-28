import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Option, Record, Tuple } from 'effect';

import { capturePlacement } from '#src/shared/model/capture-request.ts';
import { benchRun, buildRun, captureRun, commandedRun, compileDatabaseRun, editorRun, gameRun, generateRun, globalShadersRun, mcpListRun, mcpWaitRun, testRun } from '#src/shared/model/engine-runs.ts';
import { FRONT, OFFLINE, QHD, STAGE } from '#tests/helpers/run-fixtures.ts';
import { STAND_IN_ENGINE } from '#tests/helpers/stage-fixtures.ts';

/**
 * A run of every builder, after the builder's name, in the order of the names.
 */
const RUNS = [
  Tuple.make(
    'benchRun',
    benchRun(STAND_IN_ENGINE, STAGE, {
      commands: ['csvprofile start'],
      placement: capturePlacement(FRONT),
      resolution: QHD,
    }),
  ),
  Tuple.make('buildRun', buildRun(STAND_IN_ENGINE, STAGE)),
  Tuple.make('captureRun', captureRun(STAND_IN_ENGINE, STAGE, FRONT)),
  Tuple.make(
    'commandedRun',
    commandedRun(STAND_IN_ENGINE, STAGE, {
      commands: ['Perihelion.LightReach.Compare Floor'],
      placement: capturePlacement(FRONT),
      resolution: QHD,
      title: 'The comparison',
    }),
  ),
  Tuple.make('compileDatabaseRun', compileDatabaseRun(STAND_IN_ENGINE, STAGE)),
  Tuple.make('editorRun', editorRun(STAND_IN_ENGINE, STAGE)),
  Tuple.make(
    'gameRun',
    gameRun(STAND_IN_ENGINE, STAGE, {
      isWarned: false,
      resolution: QHD,
    }),
  ),
  Tuple.make('generateRun', generateRun(STAND_IN_ENGINE, STAGE, Option.none())),
  Tuple.make('globalShadersRun', globalShadersRun(STAND_IN_ENGINE, STAGE)),
  Tuple.make('mcpListRun', mcpListRun(STAND_IN_ENGINE, STAGE, Option.none())),
  Tuple.make('mcpWaitRun', mcpWaitRun(STAND_IN_ENGINE, STAGE)),
  Tuple.make('testRun', testRun(STAND_IN_ENGINE, STAGE, Option.none())),
];

/**
 * The programs that are the engine itself, with a window or without.
 */
const ENGINE_PROGRAMS = [STAND_IN_ENGINE.editor, STAND_IN_ENGINE.editorCommandLine];

describe('Every engine run', () => {
  it.effect('is held by the cases here, so that a new builder cannot be left out', () => {
    return Effect.gen(function* () {
      const builders = yield* Effect.promise(() => {
        return import('#src/shared/model/engine-runs.ts');
      });

      assert.sameMembers(Array.map(RUNS, Tuple.get(0)), Record.keys(builders));
    });
  });

  it('keeps off the internet where nobody attends it, while the editor a person opens keeps the owner’s own settings (#2491)', () => {
    const ofEngine = Array.filter(RUNS, ([, { command }]) => {
      return Array.contains(ENGINE_PROGRAMS, command);
    });

    const offline = Array.map(ofEngine, ([name, { args }]) => {
      return Tuple.make(name, Array.intersection(args, OFFLINE).length);
    });

    assert.deepStrictEqual(offline, [
      ['benchRun', OFFLINE.length],
      ['captureRun', OFFLINE.length],
      ['commandedRun', OFFLINE.length],
      ['editorRun', 0],
      ['gameRun', OFFLINE.length],
      ['generateRun', OFFLINE.length],
      ['globalShadersRun', OFFLINE.length],
      ['testRun', OFFLINE.length],
    ]);
  });

  it('is stopped from outside where nobody attends it, once it outlived the hour the engine gives itself and its last minutes, and never where a person or the program itself ends it', () => {
    const deadlines = Array.map(RUNS, ([name, { deadline }]) => {
      return Tuple.make(name, Duration.toMinutes(deadline));
    });

    assert.deepStrictEqual(deadlines, [
      ['benchRun', 65],
      ['buildRun', Infinity],
      ['captureRun', 65],
      ['commandedRun', 65],
      ['compileDatabaseRun', 30],
      ['editorRun', Infinity],
      ['gameRun', Infinity],
      ['generateRun', 65],
      ['globalShadersRun', 65],
      ['mcpListRun', Infinity],
      ['mcpWaitRun', Infinity],
      ['testRun', 65],
    ]);
  });
});
