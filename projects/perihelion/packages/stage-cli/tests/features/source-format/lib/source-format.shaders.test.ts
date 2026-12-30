import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { hermeticGit } from '@microeinhundert/git/testing';
import { Effect, FileSystem, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { checkSources, writeSources } from '#src/features/source-format/lib/source-format.ts';
import { SourcePlaceholderHeld, SourcesUnformatted, SourceTokensChanged } from '#src/features/source-format/model/format-failures.ts';
import { projectWith } from '#tests/helpers/laid-out-project.ts';

/**
 * A shader with its layout lost: a compute shader's attribute and semantics, an engine's loop macro, a swizzle, a
 * struct filled with zeros and an include out of the alphabet's order.
 */
const CRAMPED_SHADER = unindent`
  #include "/Engine/Private/SceneData.ush"
  #include "/Engine/Private/Common.ush"
  #include "/Engine/Shared/Beat.h"
  #include "/Engine/Shared/Bar.h"
  struct FStageBar { float3 Colour : TEXCOORD0; };
  [numthreads(BAR_GROUP,1,1)][WaveSize(32)] void Trace(uint3 Group:SV_GroupID,inout uint Thread:SV_GroupIndex){
  FStageBar Bar=(FStageBar)0;
  UNROLL
  for(int Beat=0;Beat<4;++Beat){Bar.Colour+=Beats[Beat].xyz;}
  [branch] if(Bar.Colour.x>1.0){return;}else{Reaches[Group.xy]=-Bar.Colour.x;}}
`;

/**
 * {@link CRAMPED_SHADER} as the project lays it out.
 */
const LAID_OUT_SHADER = unindent`
  #include "/Engine/Private/SceneData.ush"
  #include "/Engine/Private/Common.ush"
  #include "/Engine/Shared/Beat.h"
  #include "/Engine/Shared/Bar.h"
  struct FStageBar
  {
  \tfloat3 Colour : TEXCOORD0;
  };
  [numthreads(BAR_GROUP, 1, 1)]
  [WaveSize(32)]
  void Trace(uint3 Group : SV_GroupID, inout uint Thread : SV_GroupIndex)
  {
  \tFStageBar Bar = (FStageBar)0;
  \tUNROLL
  \tfor (int Beat = 0; Beat < 4; ++Beat)
  \t{
  \t\tBar.Colour += Beats[Beat].xyz;
  \t}
  \t[branch]
  \tif (Bar.Colour.x > 1.0)
  \t{
  \t\treturn;
  \t}
  \telse
  \t{
  \t\tReaches[Group.xy] = -Bar.Colour.x;
  \t}
  }
`;

/**
 * A source that hands a material its HLSL as text, with the layout of the text lost.
 */
const CRAMPED_TEXT = unindent`
  const TCHAR* const Body = TEXT(R"hlsl(
  const float Bar=floor(Beat/4.0);
  if(Bar>1.0){return Bar;}
  return 0.0;
  )hlsl");
`;

/**
 * {@link CRAMPED_TEXT} as the project lays it out.
 */
const LAID_OUT_TEXT = unindent`
  const TCHAR* const Body = TEXT(R"hlsl(
  \tconst float Bar = floor(Beat / 4.0);
  \tif (Bar > 1.0)
  \t{
  \t\treturn Bar;
  \t}
  \treturn 0.0;
  )hlsl");
`;

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Source format of shaders', (it) => {
  it.effect("lays out the HLSL of Shaders/ and of the texts in the C++, in the C++'s layout, with each attribute on its own line and the includes in the order they are written in", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* projectWith({
        'Shaders/Bar.usf': `${CRAMPED_SHADER}\n`,
        'Source/Perihelion/Bar.cpp': `${CRAMPED_TEXT}\n`,
      });

      yield* writeSources(root);

      const shader = yield* fileSystem.readFileString(path.join(root, 'Shaders/Bar.usf'));
      const source = yield* fileSystem.readFileString(path.join(root, 'Source/Perihelion/Bar.cpp'));
      const printed = yield* TestConsole.logLines;

      assert.strictEqual(shader, `${LAID_OUT_SHADER}\n`);
      assert.strictEqual(source, `${LAID_OUT_TEXT}\n`);
      assert.deepStrictEqual(printed, ['formatted Shaders/Bar.usf', 'formatted Source/Perihelion/Bar.cpp']);

      yield* checkSources(root);
    }).pipe(hermeticGit);
  });

  it.effect('leaves the shaders a C++ file includes in the order they are written in, and sorts its headers', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const shaders = '#include "StageLimb.ush"\n#include "/Engine/Private/Common.ush" // the engine\n#include "StageBar.usf"               // reads the limb\n';

      const root = yield* projectWith({
        'Shaders/Beat.ush': '#pragma once\n',
        'Source/Perihelion/Bar.cpp': `#include "ScreenAtlas.h"\n#include "Bar.h"\n\nnamespace Bar\n{\n${shaders}}\n`,
      });

      yield* writeSources(root);

      const source = yield* fileSystem.readFileString(path.join(root, 'Source/Perihelion/Bar.cpp'));

      assert.strictEqual(source, `#include "Bar.h"\n#include "ScreenAtlas.h"\n\nnamespace Bar\n{\n${shaders}}\n`);
    }).pipe(hermeticGit);
  });

  it.effect('fails the check with SourcesUnformatted on a shader that is not laid out', () => {
    return Effect.gen(function* () {
      const root = yield* projectWith({
        'Shaders/Bar.usf': `${CRAMPED_SHADER}\n`,
        'Shaders/Beat.ush': '#pragma once\n',
      });

      const result = yield* Effect.result(checkSources(root));

      assertFailure(
        result,
        SourcesUnformatted.make({
          files: ['Shaders/Bar.usf'],
          message: 'clang-format would change Shaders/Bar.usf: run `npm run fmt`.',
        }),
      );
    }).pipe(hermeticGit);
  });

  it.effect('fails with SourceTokensChanged where clang-format runs the closers of two template arguments into a shift', () => {
    return Effect.gen(function* () {
      const root = yield* projectWith({
        'Shaders/Bar.ush': '#pragma once\nStructuredBuffer<vector<float, 4> > StageBars;\n',
      });

      const result = yield* Effect.result(writeSources(root));

      assertFailure(
        result,
        SourceTokensChanged.make({
          file: 'Shaders/Bar.ush',
          line: 2,
          message:
            'Shaders/Bar.ush:2: laying out this HLSL would change it, `>` to `>>`, so no file is written. clang-format reads HLSL as C++ and may only move white space in it: write the statement another way, or take the option that rewrites it out of .clang-format.',
        }),
      );
    }).pipe(hermeticGit);
  });

  it.effect('fails with SourcePlaceholderHeld, and writes nothing, where a text it lays out holds a placeholder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const printed = 'const TCHAR* const Body = TEXT(R"hlsl(\n\treturn Beat * %d;\n)hlsl");\n';

      const root = yield* projectWith({
        'Shaders/Bar.usf': CRAMPED_SHADER,
        'Source/Perihelion/Bar.cpp': printed,
      });

      const checked = yield* Effect.result(checkSources(root));
      const written = yield* Effect.result(writeSources(root));
      const shader = yield* fileSystem.readFileString(path.join(root, 'Shaders/Bar.usf'));
      const source = yield* fileSystem.readFileString(path.join(root, 'Source/Perihelion/Bar.cpp'));

      const refusal = SourcePlaceholderHeld.make({
        file: 'Source/Perihelion/Bar.cpp',
        line: 2,
        message: 'Source/Perihelion/Bar.cpp:2: `%d` in HLSL that is laid out, which clang-format reads as a remainder and takes apart, so no file is written: hand the number to the expression as an input.',
      });

      assertFailure(checked, refusal);
      assertFailure(written, refusal);
      assert.strictEqual(shader, CRAMPED_SHADER);
      assert.strictEqual(source, printed);
    }).pipe(hermeticGit);
  });

  it.effect('fails with SourceTokensChanged, and writes nothing, where the style has clang-format change more than white space', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const braceless = 'void Rise()\n{\n\tif (Beat)\n\t\treturn;\n}\n';

      const root = yield* projectWith(
        {
          'Shaders/Bar.ush': '#pragma once\nstatic const float  Bars = 8.0;\n',
          'Shaders/Rise.ush': braceless,
        },
        'InsertBraces: true\n',
      );

      const result = yield* Effect.result(writeSources(root));

      const kept = yield* fileSystem.readFileString(path.join(root, 'Shaders/Bar.ush'));
      const printed = yield* TestConsole.logLines;

      assertFailure(
        result,
        SourceTokensChanged.make({
          file: 'Shaders/Rise.ush',
          line: 4,
          message:
            'Shaders/Rise.ush:4: laying out this HLSL would change it, `return` to `{`, so no file is written. clang-format reads HLSL as C++ and may only move white space in it: write the statement another way, or take the option that rewrites it out of .clang-format.',
        }),
      );
      assert.include(kept, 'float  Bars');
      assert.deepStrictEqual(printed, []);
    }).pipe(hermeticGit);
  });
});
