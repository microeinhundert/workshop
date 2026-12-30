import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { type ProcessAnswer, signalled } from '@microeinhundert/test-kit';
import { Effect, pipe, Runtime, String } from 'effect';

import { AutomationReportUnreadable, AutomationTestsCrashed } from '#src/features/automation-tests/model/automation-failures.ts';
import { runFilesStem, withRunLog } from '#tests/helpers/agent-runs.ts';
import { ASSERTION_CRASH_LOG, BAD_ACCESS_CRASH_LOG, LINUX_CRASH_LOG, LOADING_CRASH_LOG, SHADER_CRASH_LOG } from '#tests/helpers/crash-logs.ts';
import { CRASHED } from '#tests/helpers/crash-results.ts';
import { passingTools } from '#tests/helpers/scripted-processes.ts';
import { lastLine, passingReport, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * How `test` fails where the engine leaves a log and no report: the failure, and the log the run gave itself.
 */
const failureOf = Effect.fnUntraced(function* (log: string, answer: ProcessAnswer) {
  const { project, result } = yield* runStage(['test'], withRunLog(log), (line) => {
    if (pipe(line, String.includes('-AgentMode'))) {
      return answer;
    }

    return passingTools();
  });

  const failure = yield* Effect.flip(Effect.fromResult(result));
  const stem = yield* runFilesStem(project, 'automation-tests');

  return {
    failure,
    file: `${stem}.log`,
    project,
  };
});

layer(NodeServices.layer)('Test command, where the engine crashes', (it) => {
  it.effect('test gives its run a log and a result file of its own', () => {
    return Effect.gen(function* () {
      const { lines, project, result } = yield* runStage(['test'], passingReport);
      const stem = yield* runFilesStem(project, 'automation-tests');

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), `-ABSLOG=${stem}.log -ResultFile=${stem}.result.json`);
    });
  });

  it.effect('test names the Spec that ran, the assertion and the stage’s first frame, from the log of that run, and ends with the engine’s code for a crash', () => {
    return Effect.gen(function* () {
      const { failure, file } = yield* failureOf(ASSERTION_CRASH_LOG, CRASHED);

      const expected = AutomationTestsCrashed.make({
        message: unindent`
          The Automation tests crashed in Perihelion.FlashWarningInput.takes a click on either control, and keeps the focus where a click lands on neither:
          Assertion failed: (Index >= 0) & (Index < ArrayNum) [File:Runtime/Core/Public/Containers/Array.h] [Line: 1311]
          Array index out of bounds: 11 into an array of size 0
          at FFlashWarningInputSpec::Click(TSharedRef<SWidget, (ESPMode)1> const&)
          No report was written; the run’s log: ${file}
        `,
      });

      deepStrictEqual(failure, expected);
      assert.strictEqual(expected[Runtime.errorExitCode], 3);
    });
  });

  it.effect('test names the fatal error’s line where no assertion failed, though a signal ended the engine', () => {
    return Effect.gen(function* () {
      const { failure, file } = yield* failureOf(BAD_ACCESS_CRASH_LOG, signalled('SIGSEGV'));

      deepStrictEqual(
        failure,
        AutomationTestsCrashed.make({
          message: unindent`
            The Automation tests crashed in Perihelion.PlanModel.Texture coordinates.mirror no layout of any piece, seen from outside in Unreal's world:
            SIGSEGV: invalid attempt to access memory at address 0xb1a70d9a1f8
            at FPlanModelSpec::MirroredTriangles(UE::Geometry::FDynamicMesh3 const&, int)
            No report was written; the run’s log: ${file}
          `,
        }),
      );
    });
  });

  it.effect('test names the signal and the stage’s first frame of a crash on Linux', () => {
    return Effect.gen(function* () {
      const { failure, file } = yield* failureOf(LINUX_CRASH_LOG, signalled('SIGSEGV'));

      deepStrictEqual(
        failure,
        AutomationTestsCrashed.make({
          message: unindent`
            The Automation tests crashed in Perihelion.DeskOpening.programmer.lies over the show from its first beat on and never over the opening:
            Unhandled Exception: SIGSEGV: invalid attempt to write memory at address 0x00007fff469e6268
            at Perihelion::FDesk::LookAhead()
            No report was written; the run’s log: ${file}
          `,
        }),
      );
    });
  });

  it.effect('test says that no Spec had started where the engine crashed before one did, though it ended with 0', () => {
    return Effect.gen(function* () {
      const { failure, file } = yield* failureOf(LOADING_CRASH_LOG, passingTools());

      deepStrictEqual(
        failure,
        AutomationTestsCrashed.make({
          message: unindent`
            The Automation tests crashed before a Spec started:
            SIGSEGV: invalid attempt to access memory at address 0x290
            at UPerihelionStagePart::Assemble()
            No report was written; the run’s log: ${file}
          `,
        }),
      );
    });
  });

  it.effect('test names the Spec that ended last where none ran, with the first two lines of what the engine says, and no frame where the stage has none', () => {
    return Effect.gen(function* () {
      const { failure, file } = yield* failureOf(SHADER_CRASH_LOG, CRASHED);

      deepStrictEqual(
        failure,
        AutomationTestsCrashed.make({
          message: unindent`
            The Automation tests crashed after Perihelion.StageSpace.stands upstage had ended:
            Fatal error: [File:./Runtime/Engine/Private/ShaderCompiler/ShaderCompiler.cpp] [Line: 2374]
            Failed to compile default material /Engine/EngineMaterials/WorldGridMaterial.WorldGridMaterial!
            No report was written; the run’s log: ${file}
          `,
        }),
      );
    });
  });

  it.effect('test says that there is no report where the engine ended with 0 and left neither one nor a log', () => {
    return Effect.gen(function* () {
      const { project, result } = yield* runStage(['test']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        AutomationReportUnreadable.make({
          message: `The Automation tests left no readable report in ${project}/Saved/Automation/Report: NotFound: FileSystem.readFile (${project}/Saved/Automation/Report/index.json)`,
        }),
      );
    });
  });
});
