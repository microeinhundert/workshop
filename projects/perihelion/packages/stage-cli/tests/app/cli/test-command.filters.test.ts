import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { causeProblem } from '@microeinhundert/effect-kit';
import { Array, ByteSize, Effect, FileSystem, Path, Schema, String } from 'effect';
import type { ChildProcess } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { AutomationTestsFailed } from '#src/features/automation-tests/model/automation-failures.ts';
import { TestSeconds } from '#src/features/automation-tests/model/test-seconds.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { withRunLog } from '#tests/helpers/agent-runs.ts';
import { IDLE_PART_LOG, UNCRASHED_TEST_LOG } from '#tests/helpers/crash-logs.ts';
import { type EngineWrites, lastLine, runStage, runStageOn } from '#tests/helpers/stage-runs.ts';
import { argumentsOf, withAutomationReport, withPartReport } from '#tests/helpers/written-files.ts';

/**
 * Reads how long tests took from the text of a file of it.
 */
const decodeSeconds = Schema.decodeEffect(Schema.fromJsonString(TestSeconds));

/**
 * Runs the command line on a machine that holds two engines.
 */
const runOnHostOfTwo = runStageOn({
  memory: ByteSize.gibibytes(32),
  threads: 12,
});

/**
 * The report of an engine in which a test of the desk and one of the Score passed, the latter in 40 seconds.
 */
const BOTH_PASSED =
  '{"succeeded":2,"succeededWithWarnings":0,"failed":0,"notRun":0,"inProcess":0,"tests":[{"fullTestPath":"Perihelion.Desk.holds","state":"Success","duration":2,"entries":[]},{"fullTestPath":"Perihelion.Score.loops","state":"Success","duration":40,"entries":[]}]}';

/**
 * The report of an engine in which the test of the desk passed and that of the Score failed after a second.
 */
const ONE_FAILED =
  '{"succeeded":1,"succeededWithWarnings":0,"failed":1,"notRun":0,"inProcess":0,"tests":[{"fullTestPath":"Perihelion.Desk.holds","state":"Success","duration":2,"entries":[]},{"fullTestPath":"Perihelion.Score.loops","state":"Fail","duration":1,"entries":[]}]}';

/**
 * The report of an engine whose stage had no test.
 */
const NONE_RAN = '{"succeeded":0,"succeededWithWarnings":0,"failed":0,"notRun":0,"inProcess":0,"tests":[]}';

/**
 * The log of a part of the tests, of which the second had none to run.
 */
const logOfIdleSecond = (command: ChildProcess.Command) => {
  if (Array.contains(argumentsOf(command), '-TestPart=1')) {
    return IDLE_PART_LOG;
  }

  return UNCRASHED_TEST_LOG;
};

/**
 * How long tests took, as a file of it holds them.
 */
const secondsIn = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file);

  return yield* decodeSeconds(text);
});

/**
 * Engines that write a report of their tests, on a host that remembers the text given of how long tests took.
 */
const remembering = (remembered: string, report: string): EngineWrites => {
  return Effect.fnUntraced(function* (effect) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const { rememberedSeconds } = yield* StageProject;

    yield* fileSystem.makeDirectory(path.dirname(rememberedSeconds), {
      recursive: true,
    });
    yield* fileSystem.writeFileString(rememberedSeconds, remembered);

    return yield* withAutomationReport(effect, report);
  });
};

layer(NodeServices.layer, {
  buildPerTest: true,
})('Test command with filters', (it) => {
  it.effect('test takes several filters in one call and runs their tests in one engine', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['test', '--filter', 'Perihelion.Desk', '--filter', 'Perihelion.Score', '--filter', 'Perihelion.Desk'], (effect) => {
        return withAutomationReport(effect, BOTH_PASSED);
      });

      const printed = yield* TestConsole.logLines;

      assertSuccess(result, undefined);
      assert.lengthOf(Array.filter(lines, String.includes('-AgentMode')), 1);
      assert.include(lastLine(lines), '-ExecCmds=Automation RunTests ^Perihelion.Desk+^Perihelion.Score; SoftQuit -ReportExportPath=');
      assert.deepStrictEqual(printed, ['passed 2 Automation tests']);
    });
  });

  it.effect('test fails naming a filter that matches no test, though the tests of the others passed', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['test', '--filter', 'Perihelion.Desk', '--filter', 'Perihelion.Nothing'], (effect) => {
        return withAutomationReport(effect, BOTH_PASSED);
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        AutomationTestsFailed.make({
          message: '2 Automation tests passed, but the engine found no test whose name starts with Perihelion.Nothing.',
        }),
      );
    });
  });

  it.effect.each([
    {
      engines: 2,
      remembered: '{"Perihelion.Desk.holds":25,"Perihelion.Score.loops":40}',
      why: 'their tests took long enough the last time',
    },
    {
      engines: 1,
      remembered: '{"Perihelion.Desk.holds":2,"Perihelion.Score.loops":40}',
      why: 'a second engine would start for less than its start takes',
    },
    {
      engines: 1,
      remembered: '{"Perihelion.Desk.holds":',
      why: 'what is remembered cannot be read',
    },
  ])('test starts $engines of the two engines a machine holds for some filters where $why', ({ engines, remembered }) => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runOnHostOfTwo(['test', '--filter', 'Perihelion.Desk', '--filter', 'Perihelion.Score'], remembering(remembered, BOTH_PASSED));

      assertSuccess(result, undefined);
      assert.lengthOf(Array.filter(lines, String.includes('-AgentMode')), engines);
    });
  });

  it.effect('test deals the tests to all parts by what was remembered before the run, and remembers their new times beside the others', () => {
    return Effect.gen(function* () {
      const remembered = '{"Perihelion.Air.hazes":3,"Perihelion.Score.loops":90}';
      const { lines, project, result } = yield* runOnHostOfTwo(['test', '--filter', 'Perihelion.Desk', '--filter', 'Perihelion.Score'], remembering(remembered, BOTH_PASSED));
      const dealt = yield* secondsIn(`${project}/Saved/Automation/DealtSeconds.json`);
      const now = yield* secondsIn(`${project}/Saved/TestSeconds.json`);

      assertSuccess(result, undefined);
      assert.lengthOf(Array.filter(lines, String.includes(`-TestSeconds=${project}/Saved/Automation/DealtSeconds.json`)), 2);
      assert.deepStrictEqual(dealt, {
        'Perihelion.Air.hazes': 3,
        'Perihelion.Score.loops': 90,
      });
      assert.deepStrictEqual(now, {
        'Perihelion.Air.hazes': 3,
        'Perihelion.Desk.holds': 2,
        'Perihelion.Score.loops': 40,
      });
    });
  });

  it.effect('test forgets a test that is gone after a run of every test, and keeps the time of one that failed', () => {
    return Effect.gen(function* () {
      const remembered = '{"Perihelion.Desk.holds":5,"Perihelion.Gone.stands":3,"Perihelion.Score.loops":90}';
      const { project, result } = yield* runStage(['test'], remembering(remembered, ONE_FAILED));
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const now = yield* secondsIn(`${project}/Saved/TestSeconds.json`);

      assert.include(causeProblem(failure), 'Perihelion.Score.loops (Fail)');
      assert.deepStrictEqual(now, {
        'Perihelion.Desk.holds': 2,
        'Perihelion.Score.loops': 90,
      });
    });
  });

  it.effect('test keeps all it remembers after a run of every test in which the stage had none', () => {
    return Effect.gen(function* () {
      const remembered = '{"Perihelion.Desk.holds":5,"Perihelion.Score.loops":90}';
      const { project, result } = yield* runStage(['test'], remembering(remembered, NONE_RAN));
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const now = yield* secondsIn(`${project}/Saved/TestSeconds.json`);

      assert.instanceOf(failure, AutomationTestsFailed);
      assert.deepStrictEqual(now, {
        'Perihelion.Desk.holds': 5,
        'Perihelion.Score.loops': 90,
      });
    });
  });

  it.effect('test passes and says so where what is remembered cannot be read, and leaves it as it is', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const remembered = '{"Perihelion.Air.hazes":3}';

      const { project, result } = yield* runStage(['test', '--filter', 'Perihelion.Desk'], (effect) => {
        return remembering(
          remembered,
          BOTH_PASSED,
        )(
          Effect.gen(function* () {
            const { rememberedSeconds } = yield* StageProject;

            yield* fileSystem.chmod(rememberedSeconds, 0o000);

            return yield* effect;
          }),
        );
      });

      const file = `${project}/Saved/TestSeconds.json`;
      const told = yield* TestConsole.errorLines;

      yield* fileSystem.chmod(file, 0o600);

      const now = yield* fileSystem.readFileString(file);

      assertSuccess(result, undefined);
      assert.include(Array.join(Array.map(told, String.String), ' '), `How long the Automation tests took could not be read from ${file}`);
      assert.strictEqual(now, remembered);
    });
  });

  it.effect('test --parts passes where the stage had no test to give one of the parts', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['test', '--parts', '2', '--filter', 'Perihelion.Score'], (effect) => {
        return withRunLog(logOfIdleSecond)(withPartReport(effect, 1, BOTH_PASSED));
      });

      assertSuccess(result, undefined);
    });
  });
});
