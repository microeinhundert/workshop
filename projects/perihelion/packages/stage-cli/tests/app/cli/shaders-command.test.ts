import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { hermeticGit } from '@microeinhundert/git/testing';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { ShaderFindingsReported } from '#src/features/shaders/model/shader-failures.ts';
import { SourcesLinked, SourcesMissing } from '#src/features/sources/model/source-failures.ts';
import { projectOf } from '#tests/helpers/laid-out-project.ts';
import { stage } from '#tests/helpers/stage-runs.ts';
import { inStage } from '#tests/helpers/stand-in-project.ts';

/**
 * A shader in the style.
 */
const STYLED = '#pragma once\n\n/**\n * The bars.\n */\n\nstatic const float StageBarWidth = 0.5;\n';

/**
 * A shader with a constant out of the style, twice.
 */
const ODD = '#pragma once\n\n/**\n * The beats.\n */\n\nstatic const float Beats = 4.;\n';

/**
 * Runs `shaders` in a stage: how it ended.
 */
const runShaders = (root: string) => {
  return stage(['shaders']).pipe(inStage(root), hermeticGit, Effect.result);
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Shaders command', (it) => {
  it.effect('fails on what it finds in Shaders/ and in the HLSL of the C++ below Source/, each problem with its place and what to write', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf({
        'Shaders/notes.txt': 'return 1.;',
        'Shaders/StageBar.ush': STYLED,
        'Shaders/StageBeat.ush': ODD,
        'Source/Perihelion/Bars.cpp': 'int32 Bars = 8;\n',
        'Source/PerihelionEditor/Private/Beats.cpp': 'const TCHAR* const Body = TEXT("return (int)StageBeats;");\n',
      });

      const result = yield* runShaders(root);
      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, [
        'Shaders/StageBeat.ush:7 prefix: `Beats` is global to every shader and material that includes this file: write `StageBeats`.',
        'Shaders/StageBeat.ush:7 literal: `4.`: write `4.0`, a float with digits on both sides of its point or bare before an exponent, and no suffix.',
        "Source/PerihelionEditor/Private/Beats.cpp:1 cast: `(int)` is C's cast: write `int(…)`.",
      ]);
      assertFailure(
        result,
        ShaderFindingsReported.make({
          count: 3,
          message: 'shaders: 3 problems in 2 files, listed above.',
        }),
      );
    });
  });

  it.effect('says so where nothing is wrong, and how much it read, which is nothing that git ignores or a tool writes', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf({
        '.gitignore': 'Local.ush\n',
        'Shaders/Local.ush': ODD,
        'Shaders/StageBar.ush': STYLED,
        'Source/Perihelion/Bars.cpp': 'int32 Bars = 8;\n',
        'Source/Perihelion/Bars.gen.cpp': 'const TCHAR* const Body = TEXT("return (int)StageBeats;");\n',
        'Source/PerihelionEditor/Private/Beats.cpp': 'const TCHAR* const Body = TEXT("return StageBarWidth;");\n',
      });

      const result = yield* runShaders(root);
      const printed = yield* TestConsole.logLines;

      assertSuccess(result, undefined);
      assert.deepStrictEqual(printed, ['shaders: nothing wrong in 1 shader and the HLSL of 1 C++ file']);
    });
  });

  it.effect('fails with SourcesMissing, and says of nothing that it is right, where Shaders/ is not there', () => {
    return Effect.gen(function* () {
      const root = yield* projectOf({
        'Source/Perihelion/Bars.cpp': 'int32 Bars = 8;\n',
      });

      const result = yield* runShaders(root);
      const printed = yield* TestConsole.logLines;

      assertFailure(
        result,
        SourcesMissing.make({
          message: 'no folder Shaders/ in the stage, which keeps its sources in Shaders/ and Source/: run it in a whole checkout.',
          names: ['Shaders'],
        }),
      );
      assert.deepStrictEqual(printed, []);
    });
  });

  it.effect('fails with SourcesLinked on a shader that stands behind a link', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* projectOf({
        'Shaders/StageBar.ush': STYLED,
        'Source/Perihelion/Bars.cpp': 'int32 Bars = 8;\n',
      });

      const elsewhere = path.join(root, '../elsewhere');

      yield* writeFiles(elsewhere, {
        'StageBeat.ush': STYLED,
      });
      yield* fileSystem.symlink(elsewhere, path.join(root, 'Shaders/Linked'));

      const result = yield* runShaders(root);

      assertFailure(
        result,
        SourcesLinked.make({
          links: ['Shaders/Linked'],
          message: 'links, which are neither read nor written through: Shaders/Linked. Take them out of Source/ and Shaders/, and name a file where it stands.',
        }),
      );
    });
  });
});
