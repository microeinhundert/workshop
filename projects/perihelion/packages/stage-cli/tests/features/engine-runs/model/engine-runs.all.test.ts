import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Option, Record, Tuple } from 'effect';

import { capturePlacement } from '#src/features/captures/model/capture-request.ts';
import { benchRun, buildRun, captureRun, commandedRun, compileDatabaseRun, editorRun, gameRun, generateRun, globalShadersRun, mcpListRun, mcpWaitRun, sittingRun, testRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { FRONT, OFFLINE, QHD, STAGE } from '#tests/helpers/run-inputs.ts';
import { STAND_IN_ENGINE } from '#tests/helpers/stand-in-engine.ts';

/**
 * A run of every builder, after the builder's name, in the order of the names.
 */
const RUNS = [
  Tuple.make(
    'benchRun',
    benchRun(STAND_IN_ENGINE, STAGE, {
      commands: ['csvprofile start'],
      placement: capturePlacement(FRONT),
      profile: '/stage/Saved/Profiling/CSV/bench.csv',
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
      isSilent: false,
      isWarned: false,
      logsPictures: false,
      resolution: QHD,
      variables: {},
    }),
  ),
  Tuple.make('generateRun', generateRun(STAND_IN_ENGINE, STAGE, Option.none())),
  Tuple.make('globalShadersRun', globalShadersRun(STAND_IN_ENGINE, STAGE)),
  Tuple.make('mcpListRun', mcpListRun(STAND_IN_ENGINE, STAGE, Option.none())),
  Tuple.make('mcpWaitRun', mcpWaitRun(STAND_IN_ENGINE, STAGE)),
  Tuple.make(
    'sittingRun',
    sittingRun(STAND_IN_ENGINE, STAGE, {
      commands: ['Perihelion.Alternate 60 1 Agent.Capture sitting-start 1'],
      files: ['sitting-start.png'],
      placement: capturePlacement(FRONT),
      resolution: QHD,
    }),
  ),
  Tuple.make(
    'testRun',
    testRun(STAND_IN_ENGINE, STAGE, {
      prefix: Option.none(),
      testPart: Option.none(),
    }),
  ),
];

/**
 * The programs that are the engine itself, with a window or without.
 */
const ENGINE_PROGRAMS = [STAND_IN_ENGINE.editor, STAND_IN_ENGINE.editorCommandLine];

/**
 * The switches of a run nobody attends: agent mode, and the bounds the engine ends itself at.
 */
const UNATTENDED_SWITCHES = ['-AgentMode', '-ExitTimeout=3600', '-NoProgressTimeout=600'];

describe('Every engine run', () => {
  it.effect('is held by the cases here, so that a new builder cannot be left out', () => {
    return Effect.gen(function* () {
      const builders = yield* Effect.promise(() => {
        return import('#src/features/engine-runs/model/engine-runs.ts');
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
      ['sittingRun', OFFLINE.length],
      ['testRun', OFFLINE.length],
    ]);
  });

  it('is in agent mode and gives itself an hour where nobody attends it, and nowhere else', () => {
    const kinds = Array.map(RUNS, ([name, { args, kind }]) => {
      return Tuple.make(name, kind, Array.intersection(args, UNATTENDED_SWITCHES).length);
    });

    assert.deepStrictEqual(kinds, [
      ['benchRun', 'unattended', UNATTENDED_SWITCHES.length],
      ['buildRun', 'tool', 0],
      ['captureRun', 'unattended', UNATTENDED_SWITCHES.length],
      ['commandedRun', 'unattended', UNATTENDED_SWITCHES.length],
      ['compileDatabaseRun', 'tool', 0],
      ['editorRun', 'attended', 0],
      ['gameRun', 'attended', 0],
      ['generateRun', 'unattended', UNATTENDED_SWITCHES.length],
      ['globalShadersRun', 'unattended', UNATTENDED_SWITCHES.length],
      ['mcpListRun', 'tool', 0],
      ['mcpWaitRun', 'tool', 0],
      ['sittingRun', 'unattended', UNATTENDED_SWITCHES.length],
      ['testRun', 'unattended', UNATTENDED_SWITCHES.length],
    ]);
  });

  it('clears what its proof reads of the results an earlier run may have left', () => {
    const clearing = Array.filter(RUNS, ([, { clears }]) => {
      return clears.length > 0;
    });

    const cleared = Array.map(clearing, ([name, { clears }]) => {
      return Tuple.make(name, clears);
    });

    assert.deepStrictEqual(cleared, [
      ['benchRun', ['/stage/Saved/Profiling/CSV/bench.csv']],
      ['captureRun', ['/stage/Saved/Agent/front.png', '/stage/Saved/Agent/front.json', '/stage/Saved/Agent/front.frames']],
      ['generateRun', ['/stage/Saved/Generated.txt']],
      ['globalShadersRun', [STAGE.cookedShaders]],
      ['sittingRun', ['/stage/Saved/Agent/sitting-start.png']],
      ['testRun', ['/stage/Saved/Automation/Report']],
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
      ['sittingRun', 65],
      ['testRun', 65],
    ]);
  });
});
