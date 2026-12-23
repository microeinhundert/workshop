import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { declarationReports, shaderReports, statementReports } from '#tests/helpers/shader-reports.ts';

describe('Shader findings about names', () => {
  it('pass declarations in the style: whole words in PascalCase, every global name with its prefix, every boolean and sampler named as such', () => {
    const found = declarationReports(unindent`
      static const float2 StageBarSizes[2] = {float2(1.0, 2.0), float2(3.0, 4.0)};

      struct FStageBar
      {
      \tfloat3 Colour;
      \tbool bIsLit;
      };

      float3 StageBarAt(Texture2D Bars, SamplerState BarsSampler, FStageBar Bar, float2 Point, float Levels[4])
      {
      \tfloat3 Sum = 0.0;

      \tUNROLL
      \tfor (int Index = 0; Index < 4; ++Index)
      \t{
      \t\tSum += Bar.Colour * Levels[Index];
      \t}

      \treturn Sum;
      }
    `);

    assert.deepStrictEqual(found, []);
  });

  it('report a name of one letter, in another case than PascalCase, or that shortens a word', () => {
    const found = statementReports(unindent`
      const float A = 1.0;
      const float2 barWidth = 1.0;
      const float2 TileUV = 1.0;
      const float3 SunDir = 1.0;
      const float BarIndex = 1.0;
    `);

    assert.deepStrictEqual(found, [
      '1 name: `A` is one letter: name what it holds in whole words.',
      '2 name: `barWidth` is not in PascalCase, in which the stage writes every name but a macro: write `BarWidth`.',
      '3 name: `TileUV` shortens a word: write `Coordinates` for `UV`.',
      '4 name: `SunDir` shortens a word: write `Direction` for `Dir`.',
    ]);
  });

  it('read the names of types with arguments, of buffers and of what stands beside a word of the language', () => {
    const found = shaderReports({
      'Shaders/Bar.usf': unindent`
        /**
         * Draws the bars.
         */

        StructuredBuffer<uint2> groups;
        groupshared float Levels[4];

        cbuffer Settings : register(b0)
        {
        \tfloat4 Colour : packoffset(c0);
        }

        float Bar(uint beat : SV_GroupIndex)
        {
        \tUNROLL
        \tfor (int Index = 0; Index < 4; ++Index)
        \t{
        \t\treturn Levels[beat];
        \t}
        }
      `,
    });

    assert.deepStrictEqual(found, [
      'Shaders/Bar.usf:5 name: `groups` is not in PascalCase, in which the stage writes every name but a macro: write `Groups`.',
      'Shaders/Bar.usf:13 name: `beat` is not in PascalCase, in which the stage writes every name but a macro: write `Beat`.',
    ]);
  });

  it('report a function, constant or struct whose name does not say it is the stage’s, by the prefix of its file', () => {
    const declarations = 'static const float Bars = 8.0;\n\nstruct FBar\n{\n\tfloat Level;\n};\n\nfloat BarLevel(FBar Bar)\n{\n\treturn Bar.Level;\n}';

    assert.deepStrictEqual(declarationReports(declarations), [
      '1 prefix: `Bars` is global to every shader and material that includes this file: write `StageBars`.',
      '3 prefix: `FBar` is global to every shader and material that includes this file: write `FStageBar`.',
      '8 prefix: `BarLevel` is global to every shader and material that includes this file: write `StageBarLevel`.',
    ]);
    assert.include(declarationReports(declarations, 'Shaders/ShowState.ush')[0], 'write `PerihelionBars`');
  });

  it('leave the names of a layout the C++ reads too, which stand in a namespace there, and of a shader nothing includes', () => {
    const declarations = 'static const float Bars = 8.0;';

    assert.deepStrictEqual(declarationReports(declarations, 'Shaders/StageBarLayout.ush'), []);
    assert.deepStrictEqual(declarationReports(declarations, 'Shaders/Bar.usf'), ['-5 guard: a `.usf` is compiled and never included, so it needs no `#pragma once`: remove it.']);
  });

  it('report a boolean that does not say so, and leave a function that answers one', () => {
    const found = declarationReports('bool StageBarPasses(bool Lit)\n{\n\tconst bool bFull = Lit;\n\treturn bFull;\n}');

    assert.deepStrictEqual(found, ['1 boolean-name: `Lit` is a bool: start its name with `bIs`, `bHas` or `bShould`.', '3 boolean-name: `bFull` is a bool: start its name with `bIs`, `bHas` or `bShould`.']);
  });

  it('report a sampler that is not named after the texture before it', () => {
    const found = declarationReports('float StageBarRead(Texture2D Bars, SamplerState Sampler, Texture3D Air, SamplerState AirSampler, float2 Point)\n{\n\treturn Point.x;\n}');

    assert.deepStrictEqual(found, ['1 sampler-name: `Sampler` reads the texture `Bars`: name it `BarsSampler`, as a material hands the two to its HLSL, and let it follow the texture.']);
  });

  it('report a parameter that says how it is passed, and an engine shader’s entry not', () => {
    const declarations = 'void StageBarSplit(in float Level, const float Width, inout float Sum, out float Rest)\n{\n}';

    assert.deepStrictEqual(declarationReports(declarations), [
      '1 parameter: `in` before `Level`: every parameter is passed in, so drop it.',
      '1 parameter: `const` before `Width`: a parameter is a copy of its own, so drop it.',
      '1 parameter: `inout` before `Sum`: return what the function makes, in a struct where that is several values.',
      '1 parameter: `out` before `Rest`: return what the function makes, in a struct where that is several values.',
    ]);
    assert.deepStrictEqual(declarationReports('void MainPS(in float4 Position : SV_Position, out float4 Colour : SV_Target0)\n{\n}', 'Shaders/Bar.usf').slice(1), []);
  });

  it('report several variables declared at once', () => {
    const found = statementReports('float Low, High;\nconst float2 Bars = float2(Low, High);\nfor (int Index = 0, Count = 4; Index < Count; ++Index)\n{\n}');

    assert.deepStrictEqual(found, [
      '1 one-declaration: `Low` is declared together with another: give each a declaration of its own.',
      '3 block-spacing: no empty line above this `for`: leave one between a block and the statement before it.',
      '3 one-declaration: `Index` is declared together with another: give each a declaration of its own.',
    ]);
  });
});
