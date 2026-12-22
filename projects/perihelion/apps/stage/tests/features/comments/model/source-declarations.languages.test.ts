import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, String } from 'effect';

import { sourceOf } from '#src/features/comments/model/source-text.ts';
import { declaredNames } from '#tests/helpers/declared-names.ts';

describe('Source declarations of shaders, build files and text that reads as code', () => {
  it('finds the structs, fields, functions and constants of a shader, their semantics read as part of them', () => {
    const names = declaredNames(
      'StagePuff.ush',
      unindent`
        #pragma once

        #define STAGE_PUFF_TAPS 32

        static const float2 Centre = float2(0.0, 5.0);

        struct FStagePuff
        {
        \tfloat3 Normal : NORMAL;
        \tfloat Vectors[4];
        };

        float4 StagePuff(float2 Coordinates : TEXCOORD0, Texture2D Billows) : SV_Target
        {
        \tconst float Large = 0.24;
        \t[unroll] for (int Index = 0; Index < 4; ++Index)
        \t{
        \t}
        \treturn Large;
        }
      `,
    );

    assert.deepStrictEqual(names, ['3 STAGE_PUFF_TAPS', '5 Centre', '7 FStagePuff', '9 FStagePuff.Normal', '10 FStagePuff.Vectors', '13 StagePuff']);
  });

  it('finds the class of a build file with its constructor, properties and methods', () => {
    const names = declaredNames(
      'Stage.Build.cs',
      unindent`
        using UnrealBuildTool;

        public class Stage : ModuleRules
        {
        \tprivate readonly string[] Names = new string[] { "Core", "Engine" };

        \tpublic bool IsEditor { get; set; } = true;

        \tpublic Stage(ReadOnlyTargetRules Target) : base(Target)
        \t{
        \t\tPublicDependencyModuleNames.AddRange(Names);
        \t}

        \t[Obsolete]
        \tprivate static string PathOf(string Name) => @"C:\Stage\" + Name;
        }
      `,
    );

    assert.deepStrictEqual(names, ['3 Stage', '5 Stage.Names', '7 Stage.IsEditor', '9 Stage.Stage', '14 Stage.PathOf']);
  });

  it('reads no declaration in a comment or a string, whichever brackets they hold', () => {
    const names = declaredNames(
      'Text.h',
      unindent`
        /** A block } of int32 Nothing; */
        const TCHAR* Extinction = TEXT(R"(
        \tfloat Inner() { return "; }
        )");
        // int32 Commented; {
        constexpr int32 Grouped = 1'000'000;
        constexpr TCHAR Quote = '"';
      `,
    );

    assert.deepStrictEqual(names, ['2 Extinction', '6 Grouped', '7 Quote']);
  });

  it.each([
    {
      text: '// The root, C:\\\npublic string Root;\n',
      told: ['// The root, C:\\'],
      written: 'a comment that ends in a backslash, which carries no line over',
    },
    {
      text: 'string Shader = """\n// no comment\n""";\n',
      told: [],
      written: 'a raw string that holds a line in slashes',
    },
    {
      text: 'string Path = @"C:\\\n// no ""comment""\n";\n',
      told: [],
      written: 'a verbatim string that holds one behind a backslash',
    },
    {
      text: 'string Link = $"{Name("a")}: {Name("// b")}"; // The link.\n',
      told: ['// The link.'],
      written: 'a string that holds another in its braces',
    },
  ])('tells the comments of C# from $written', ({ text, told }) => {
    assert.deepStrictEqual(
      Array.map(sourceOf('Stage.Build.cs', text).comments, (comment) => {
        return comment.text;
      }),
      told,
    );
  });

  it('reads a statement of many thousands of tokens', () => {
    const sum = String.repeat('1 + ', 20_000);

    assert.deepStrictEqual(declaredNames('Sum.h', `constexpr int64 Sum = ${sum}1;\nconstexpr int32 Next = 1;\n`), ['1 Sum', '2 Next']);
  });
});
