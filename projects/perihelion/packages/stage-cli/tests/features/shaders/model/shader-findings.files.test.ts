import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { declarationReports, shaderReports } from '#tests/helpers/shader-reports.ts';

/**
 * A shader another one includes, in the style.
 */
const BAR = unindent`
  #pragma once

  /**
   * The bars.
   */

  static const float StageBarWidth = 0.5;

  float StageBarAt(float Beat)
  {
  \treturn Beat * StageBarWidth;
  }
`;

/**
 * What is said of a file without a description.
 */
const UNDESCRIBED = 'description: the file does not say what it holds: describe it in a block, `/**`, ` * …` and ` */`, below its includes, with an empty line below it.';

describe('Shader findings about files', () => {
  it('pass a file in the style: the guard, the engine’s includes, the stage’s in their order, the description, the declarations', () => {
    const found = shaderReports({
      'Shaders/Bar.usf': unindent`
        #include "/Engine/Private/SceneData.ush"
        #include "/Engine/Private/Common.ush"

        #include "/Project/Perihelion/StageBar.ush"
        #include "/Project/Perihelion/StageBeat.ush"

        /**
         * Draws the bars.
         */

        /**
         * One bar.
         */
        [numthreads(STAGE_BEATS, 1, 1)]
        void Main(uint3 Id : SV_DispatchThreadID)
        {
        \tReaches[Id.xy] = StageBarAt(Id.x);
        }
      `,
      'Shaders/StageBar.ush': BAR,
      'Shaders/StageBeat.ush': '#pragma once\n\n/**\n * The beats.\n */\n\n#define STAGE_BEATS 4\n',
      'Source/Bar.cpp': 'TEXT("#if STAGE_BEATS != %d\\n#error the beats do not match\\n#endif\\n")',
    });

    assert.deepStrictEqual(found, []);
  });

  it('report a file without its guard, and a guard on a shader that nothing includes', () => {
    const found = shaderReports({
      'Shaders/Bar.usf': '#pragma once\n\n/**\n * Draws the bars.\n */\n\nfloat Bar;\n',
      'Shaders/StageBeat.ush': '/**\n * The beats.\n */\n\nstatic const float StageBeats = 4.0;\n',
    });

    assert.deepStrictEqual(found, [
      'Shaders/Bar.usf:1 guard: a `.usf` is compiled and never included, so it needs no `#pragma once`: remove it.',
      'Shaders/StageBeat.ush:1 guard: the file does not open with `#pragma once`: a material and several shaders may include it at once.',
    ]);
  });

  it('report a file that does not describe itself in a block below its includes', () => {
    const found = shaderReports({
      'Shaders/StageBar.ush': BAR,
      'Shaders/StageFirst.ush': '#pragma once\n\n/**\n * The width of a bar.\n */\nstatic const float StageFirst = 4.0;\n',
      'Shaders/StageSecond.ush': '#pragma once\n\n// The second bar.\n\nstatic const float StageSecond = 4.0;\n',
      'Shaders/StageThird.ush': '#pragma once\n\n/**\n * The third bar.\n */\n\n#include "/Project/Perihelion/StageBar.ush"\n\nstatic const float StageThird = StageBarWidth;\n',
    });

    assert.deepStrictEqual(found, [`Shaders/StageFirst.ush:3 ${UNDESCRIBED}`, `Shaders/StageSecond.ush:3 ${UNDESCRIBED}`, 'Shaders/StageThird.ush:7 include: this include stands below the description or the code: move it up, below the guard.']);
  });

  it('pass a description below includes that the C++, which reads the shader too, passes over', () => {
    const found = shaderReports({
      'Shaders/StageBar.ush': BAR,
      'Shaders/StageTwo.ush': '#pragma once\n\n#ifndef __cplusplus\n#include "/Project/Perihelion/StageBar.ush"\n#endif\n\n/**\n * Two bars.\n */\n\nstatic const float StageTwo = StageBarWidth;\n',
    });

    assert.deepStrictEqual(found, []);
  });

  it('report an include by another path than the one the engine maps, and out of order', () => {
    const files = {
      'Shaders/StageBar.ush': BAR,
      'Shaders/StageBeat.ush': '#pragma once\n\n/**\n * The beats.\n */\n\nstatic const float StageBeats = 4.0;\n',
    };

    const found = shaderReports({
      ...files,
      'Shaders/Third.usf': unindent`
        #include "/Project/Perihelion/StageBeat.ush"
        #include "StageBar.ush"
        #include "/Engine/Private/Common.ush"

        /**
         * Draws the third.
         */

        float Third()
        {
        \treturn StageBarAt(StageBeats);
        }
      `,
    });

    assert.deepStrictEqual(found, [
      'Shaders/Third.usf:2 include: `StageBar.ush` is found beside this file alone: write its whole path, `/Project/Perihelion/StageBar.ush`.',
      'Shaders/Third.usf:2 include: `StageBar.ush` stands below `StageBeat.ush`: sort the stage’s includes by name.',
      'Shaders/Third.usf:3 include: the engine’s includes stand first, in a block of their own.',
    ]);
  });

  it('report what a file uses of another it does not include, once for each file, and an include it uses nothing of', () => {
    const found = shaderReports({
      'Shaders/StageBar.ush': BAR,
      'Shaders/StageBeat.ush': unindent`
        #pragma once

        #include "/Project/Perihelion/StageEmpty.ush"

        /**
         * The beats.
         */

        float StageBeatAt(float Beat)
        {
        \treturn StageBarAt(Beat) * StageBarWidth;
        }
      `,
      'Shaders/StageEmpty.ush': '#pragma once\n\n/**\n * The silence.\n */\n\nstatic const float StageSilence = 0.0;\n',
    });

    assert.deepStrictEqual(found, [
      'Shaders/StageBeat.ush:3 include: nothing of `StageEmpty.ush` is used here: remove the include.',
      'Shaders/StageBeat.ush:11 include: `StageBarAt` is declared in `StageBar.ush`, which this file reaches only by another’s includes: add `#include "/Project/Perihelion/StageBar.ush"`.',
    ]);
  });

  it('pass a vertex factory, whose functions carry the names the engine asks for and whose last include is the engine’s stand-ins for the rest', () => {
    const found = shaderReports({
      'Shaders/BarVertexFactory.ush': unindent`
        #include "/Engine/Private/VertexFactoryCommon.ush"

        #include "/Project/Perihelion/StageBar.ush"

        /**
         * How the engine's passes draw the bars.
         */

        StructuredBuffer<float3> BarPlaces;

        float3 VertexFactoryGetWorldNormal(uint Bar)
        {
        \treturn BarPlaces[Bar] * StageBarWidth;
        }

        #include "/Engine/Private/VertexFactoryDefaultInterface.ush"
      `,
      'Shaders/Second.usf': '/**\n * Draws a bar.\n */\n\nfloat3 Main()\n{\n\treturn VertexFactoryGetWorldNormal(0);\n}\n',
      'Shaders/StageBar.ush': BAR,
    });

    assert.deepStrictEqual(found, []);
  });

  it('report a constant written as a macro that no #if reads, and one that is neither static nor const', () => {
    const found = declarationReports('#define STAGE_BAR_COUNT 8\n#define STAGE_BAR_AREA(Width) ((Width) * 2.0)\nfloat StageBarLevel = 1.0;');

    assert.deepStrictEqual(found, [
      '1 constant: `STAGE_BAR_COUNT` is a constant no `#if` reads: write it as a `static const`, which has a type, `StageBarCount`.',
      '3 constant: `StageBarLevel` is a shader parameter as it stands, which nothing sets: write `static const` before it.',
    ]);
  });

  it('pass a buffer that shared text reads, which can be no constant and is set by the pass', () => {
    const found = declarationReports('StructuredBuffer<float3> StageBarPlaces;');

    assert.deepStrictEqual(found, []);
  });
});
