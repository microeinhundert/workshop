import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { type FileTree, printedBy, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, String } from 'effect';

import { EngineRunFailed, EngineRunUnclean } from '#src/features/engine-runs/model/engine-run-failures.ts';
import { GlobalShadersBroken, GlobalShadersNotCompiled, ShaderSourcesUnusable } from '#src/features/global-shaders/model/global-shader-failures.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { CLEAN_RESULT_TEXT, runFilesStem, UNCLEAN_RESULT_TEXT, withEngineResult, withRunLog } from '#tests/helpers/agent-runs.ts';
import { withCookedShaders } from '#tests/helpers/cooked-shaders.ts';
import { ASSERTION_CRASH_LOG } from '#tests/helpers/crash-logs.ts';
import { CRASHED } from '#tests/helpers/crash-results.ts';
import { passingTools } from '#tests/helpers/scripted-processes.ts';
import { COMPILED_LOG, STRUCT_CHOICE_ERRORS, STRUCT_CHOICE_LOG } from '#tests/helpers/shader-logs.ts';
import { type EngineWrites, lastLine, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * The sources of a stand-in project with two global shaders, by path under its folder.
 */
const SOURCES: FileTree = {
  'Shaders/SmokeFill.usf': 'float Fill;\n',
  'Shaders/SmokeSee.usf': 'float See;\n',
  'Shaders/Stage.ush': 'float Stage;\n',
  'Source/Perihelion/Private/SmokePass.cpp': 'IMPLEMENT_GLOBAL_SHADER(FSmokeFillCS, "/Project/Perihelion/SmokeFill.usf", "FillCS", SF_Compute);\nIMPLEMENT_GLOBAL_SHADER(FSmokeSeeCS, "/Project/Perihelion/SmokeSee.usf", "SeeCS", SF_Compute);\n',
};

/**
 * What a run of the stand-in engine leaves: its log, its result file and the types it cooked.
 */
interface Leavings {
  readonly cooked?: readonly string[];
  readonly log?: string;
  readonly result?: string;
  readonly sources?: FileTree;
}

/**
 * A stand-in engine that compiled both shaders of a project with the {@link SOURCES}, but for what a case says.
 */
const compiling = ({ cooked = ['FSmokeFillCS', 'FSmokeSeeCS'], log = COMPILED_LOG, result = CLEAN_RESULT_TEXT, sources = SOURCES }: Leavings = {}): EngineWrites => {
  return Effect.fnUntraced(function* (effect) {
    const { root } = yield* StageProject;

    yield* Effect.orDie(writeFiles(root, sources));

    return yield* withCookedShaders(cooked)(withEngineResult(result)(withRunLog(log)(effect)));
  });
};

/**
 * Answers as the tools that pass, but for the engine, which crashes.
 */
const crashing = (line: string) => {
  if (String.includes(line, '-run=CookGlobalShaders')) {
    return CRASHED;
  }

  return passingTools();
};

layer(NodeServices.layer)('Global shaders command', (it) => {
  it.effect('has the commandlet compile the global shaders for the Mac without a renderer, says how many did and leaves none of its output', () => {
    return Effect.gen(function* () {
      const { logLines, value } = yield* printedBy(runStage(['global-shaders'], compiling()));

      const fileSystem = yield* FileSystem.FileSystem;
      const isLeft = yield* fileSystem.exists(`${value.project}/Saved/CookGlobalShaders`);

      assertSuccess(value.result, undefined);
      assert.include(lastLine(value.lines), ' -run=CookGlobalShaders -platform=Mac -AgentMode -nullrhi ');
      assert.deepStrictEqual(logLines, ['compiled 2 global shaders for the Mac']);
      assert.isFalse(isLeft);
    });
  });

  it.effect('fails with the compiler’s own message, file and line where a shader does not compile, names the log and leaves none of the output', () => {
    return Effect.gen(function* () {
      const { errorText, value } = yield* printedBy(
        runStage(
          ['global-shaders'],
          compiling({
            cooked: [],
            log: STRUCT_CHOICE_LOG,
          }),
          crashing,
        ),
      );

      const fileSystem = yield* FileSystem.FileSystem;
      const isLeft = yield* fileSystem.exists(`${value.project}/Saved/CookGlobalShaders`);
      const stem = yield* runFilesStem(value.project, 'global-shaders');

      assertFailure(
        value.result,
        GlobalShadersBroken.make({
          message: `The global shaders do not compile for the Mac:\n\n${STRUCT_CHOICE_ERRORS}`,
        }),
      );
      assert.include(errorText, `The run’s log: ${stem}.log`);
      assert.isFalse(isLeft);
    });
  });

  it.effect('fails with those errors where the engine logs them and still ends with 0', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['global-shaders'],
        compiling({
          log: STRUCT_CHOICE_LOG,
          result: UNCLEAN_RESULT_TEXT,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, GlobalShadersBroken);
    });
  });

  it.effect('passes on any other end of the engine as it is', () => {
    return Effect.gen(function* () {
      const crashed = yield* runStage(
        ['global-shaders'],
        compiling({
          log: ASSERTION_CRASH_LOG,
        }),
        crashing,
      );

      const unclean = yield* runStage(
        ['global-shaders'],
        compiling({
          result: UNCLEAN_RESULT_TEXT,
        }),
      );

      const crash = yield* Effect.flip(Effect.fromResult(crashed.result));
      const uncleanEnd = yield* Effect.flip(Effect.fromResult(unclean.result));

      assert.instanceOf(crash, EngineRunFailed);
      assert.instanceOf(uncleanEnd, EngineRunUnclean);
    });
  });

  it.effect('fails where the engine ends cleanly without a shader, naming it, whatever an earlier run left', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['global-shaders'],
        compiling({
          cooked: ['FSmokeFillCS'],
          sources: {
            ...SOURCES,
            'Saved/CookGlobalShaders/Mac/Engine/GlobalShaderCache-METAL_SM6.bin': 'an earlier run’s',
          },
        }),
      );

      assertFailure(
        result,
        GlobalShadersNotCompiled.make({
          message: 'The engine ended cleanly but compiled no shader of FSmokeSeeCS for the Mac: its ShouldCompilePermutation or a setting in Config/ switches it off there, or the build is older than Source/ (`npm run unreal:build`).',
        }),
      );
    });
  });

  it.effect('fails where the engine ends cleanly and writes no shaders at all', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(['global-shaders'], (effect) => {
        return Effect.gen(function* () {
          const { root } = yield* StageProject;

          yield* Effect.orDie(writeFiles(root, SOURCES));

          return yield* withEngineResult(CLEAN_RESULT_TEXT)(effect);
        });
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, GlobalShadersNotCompiled);
      assert.include(failure.message, 'The engine ended cleanly but left no global shaders of the Mac to read: ');
    });
  });

  it.effect('starts no engine where the project registers no global shader, or its sources cannot be read', () => {
    return Effect.gen(function* () {
      const none = yield* runStage(
        ['global-shaders'],
        compiling({
          sources: {
            'Shaders/Stage.ush': '',
            'Source/Perihelion/Bars.cpp': 'int32 Bars = 8;\n',
          },
        }),
      );

      const unreadable = yield* runStage(['global-shaders']);

      const unregistered = yield* Effect.flip(Effect.fromResult(none.result));
      const unread = yield* Effect.flip(Effect.fromResult(unreadable.result));

      assert.instanceOf(unregistered, ShaderSourcesUnusable);
      assert.instanceOf(unread, ShaderSourcesUnusable);
      assert.notInclude(lastLine(none.lines), '-run=CookGlobalShaders');
      assert.notInclude(lastLine(unreadable.lines), '-run=CookGlobalShaders');
    });
  });
});
