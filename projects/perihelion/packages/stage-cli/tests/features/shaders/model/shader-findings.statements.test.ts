import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { declarationReports, shaderReports, statementReports } from '#tests/helpers/shader-reports.ts';

describe('Shader findings about statements', () => {
  it('report a local that nothing writes again and is not const', () => {
    const found = declarationReports(unindent`
      float StageBarSum(float Beat, float Levels[2])
      {
      \tfloat Bar = Beat;
      \tfloat3 Way = Beat;
      \tfloat Sum = 0.0;
      \tfloat Ends[2] = {0.0, 1.0};
      \tfloat Later;
      \tLater = Sum;

      \tfor (int Index = 0; Index < 2; ++Index)
      \t{
      \t\tSum += Levels[Index] * Bar;
      \t\tWay.x = Ends[Index];
      \t}

      \treturn Sum + Way.x + Later + StageBarAt(Bar) + min(Bar, 1.0);
      }

      float StageBarAt(float Beat)
      {
      \tfloat Bar = 0.0;
      \tBar *= Beat;
      \treturn Bar;
      }
    `);

    assert.deepStrictEqual(found, ['3 local-const: nothing writes `Bar` after this: declare it `const`, as the C++ does its locals.', '6 local-const: nothing writes `Ends` after this: declare it `const`, as the C++ does its locals.']);
  });

  it('leave a local that a function of the engine may write', () => {
    const found = statementReports('float Sine = 0.0;\nfloat Cosine = 0.0;\nsincos(Turn, Sine, Cosine);\nFRay Ray = MakeRay(Sine, Cosine);\nTraceRay(Ray);\nreturn 1.0;\n');

    assert.deepStrictEqual(found, []);
  });

  it('read on past a bracket that nothing closes, which the check of comments reports', () => {
    assert.deepStrictEqual(statementReports('float Bar = 0.0;\nBar[0 = 1.0;\nreturn Bar[1'), ['1 local-const: nothing writes `Bar` after this: declare it `const`, as the C++ does its locals.']);
  });

  it("leave an array that is handed whole to a function, the stage's own included", () => {
    const found = declarationReports(unindent`
      float StageBarAt(float Levels[2])
      {
      \treturn Levels[0];
      }

      float StageBarEnd()
      {
      \tfloat Levels[2] = {0.0, 1.0};
      \treturn StageBarAt(Levels);
      }
    `);

    assert.deepStrictEqual(found, []);
  });

  it('leave a local of a text the C++ puts another behind, which may write it: one that returns nothing', () => {
    const found = shaderReports({
      'Source/Bar.cpp': 'TEXT("float Sum = 0.0;\\n") + TEXT("Sum += 1.0;\\n") + TEXT("return Sum;")',
    });

    assert.deepStrictEqual(found, []);
  });

  it.each([
    { kind: 'a suffix', text: '1.0f', written: '1.0' },
    { kind: 'no digit after the point', text: '1.', written: '1.0' },
    { kind: 'no digit before the point', text: '.5', written: '0.5' },
    { kind: 'a point the exponent does without', text: '1.0e-4', written: '1e-4' },
    { kind: 'an exponent in capitals', text: '1E+4', written: '1e4' },
    { kind: 'a suffix of a whole number', text: '4u', written: '4' },
    { kind: 'a suffix of a hexadecimal one', text: '0xFFu', written: '0xff' },
  ])('report a number with $kind', ({ text, written }) => {
    assert.deepStrictEqual(statementReports(`Bar = ${text};`), [`1 literal: \`${text}\`: write \`${written}\`, a float with digits on both sides of its point or bare before an exponent, and no suffix.`]);
  });

  it('leave numbers in the style', () => {
    assert.deepStrictEqual(statementReports('Bar = 1.0 + 0.25 + 1e-4 + 1.5e3 + 4 + 0xffff;'), []);
  });

  it("report C's cast of a number, and leave a struct filled with zeros", () => {
    const found = statementReports('const int Look = (int)round(Show.Look);\nFStageBar Bar = (FStageBar)0;\nBar.Level = (Look);');

    assert.deepStrictEqual(found, ["1 cast: `(int)` is C's cast: write `int(…)`."]);
  });

  it('report a step written after its name', () => {
    assert.deepStrictEqual(statementReports('Index++;\nLevels[0]--;\n++Index;'), ['1 increment: `++` after what it steps: write it before (`++Index`), as the C++ does.', '2 increment: `--` after what it steps: write it before (`--Index`), as the C++ does.']);
  });

  it('report an else and name the way out, in a shader and in the HLSL of the C++, and leave the one of a directive', () => {
    const found = shaderReports({
      'Shaders/StageBar.ush': unindent`
        #pragma once

        /**
         * The bars.
         */

        #if BARS_ARE_WIDE
        static const float StageBarWidth = 0.5;
        #else
        static const float StageBarWidth = 0.25;
        #endif

        float StageBarAt(float Beat)
        {
        \tif (Beat > 1.0)
        \t{
        \t\treturn 1.0;
        \t}
        \telse if (Beat > 0.5)
        \t{
        \t\treturn StageBarWidth;
        \t}

        \treturn 0.0;
        }
      `,
      'Source/Bar.cpp': unindent`
        TEXT(R"hlsl(
          if (Bar > 1.0)
          {
          \treturn 1.0;
          }
          else
          {
          \treturn 2.0;
          }
        )hlsl")
      `,
    });

    const wayOut = 'an `else`: a choice among named kinds is a `switch` over small functions, one of two values a `?:`, `lerp`, `min` or `max`, and an `if` that saves work or guards a step returns or stands alone.';

    assert.deepStrictEqual(found, [`Shaders/StageBar.ush:19 else: ${wayOut}`, `Source/Bar.cpp:6 else: ${wayOut}`]);
  });

  it('report a body without braces, and leave the while of a do', () => {
    const found = statementReports(unindent`
      if (Bar > 1.0)
      \treturn 1.0;

      for (int Index = 0; Index < 4; ++Index)
      \tSum += Index;

      do
      {
      \tBar *= 0.5;
      } while (Bar > 1.0);
    `);

    assert.deepStrictEqual(found, ['1 braces: the body of this `if` has no braces: write them, each on a line of its own.', '4 braces: the body of this `for` has no braces: write them, each on a line of its own.']);
  });

  it('report a conditional inside another, also in the arguments of a call, and leave two beside each other', () => {
    const found = statementReports(unindent`
      Bar = Low ? 1.0 : High ? 2.0 : 3.0;
      Bar = Low ? min(High ? 1.0 : 2.0, 3.0) : 4.0;
      Bar = min(Low ? 1.0 : 2.0, High ? 3.0 : 4.0) + (Low ? 1.0 : 2.0);
    `);

    assert.deepStrictEqual(found, [
      '1 nested-conditional: a conditional inside another: give the inner one a name first, or write a `switch` over small functions.',
      '2 nested-conditional: a conditional inside another: give the inner one a name first, or write a `switch` over small functions.',
    ]);
  });

  it('report a block without an empty line above or below it, and leave one at the start or end of another', () => {
    const found = statementReports(unindent`
      float Sum = 0.0;
      if (Bar > 1.0)
      {
      \tif (Bar > 2.0)
      \t{
      \t\tSum = 1.0;
      \t}
      }
      Sum += 1.0; // The first beat.

      // Every beat of the bar.
      UNROLL
      for (int Index = 0; Index < 4; ++Index)
      {
      \tSum += 1.0;

      \t// Up to the last.
      \t[branch]
      \tif (Sum > 4.0)
      \t{
      \t\tbreak;
      \t}
      }
    `);

    assert.deepStrictEqual(found, ['2 block-spacing: no empty line above this `if`: leave one between a block and the statement before it.', '8 block-spacing: no empty line below this block: leave one between it and the statement after it.']);
  });

  it('report two loops with no empty line between them once, at the end of the first', () => {
    const found = statementReports('do\n{\n\tBar *= 0.5;\n} while (Bar > 1.0);\n\nwhile (Bar > 0.5)\n{\n\tBar *= 0.5;\n}\nwhile (Bar > 0.2)\n{\n\tBar *= 0.5;\n}');

    assert.deepStrictEqual(found, ['9 block-spacing: no empty line below this block: leave one between it and the statement after it.']);
  });

  it('report a type of less precision than float, and a second name for a function the stage calls by another', () => {
    const found = statementReports('const half3 Way = 0.0;\nconst min16float2 Bar = 0.0;\nconst MaterialFloat Level = Pow2(Bar.x);');

    assert.deepStrictEqual(found, [
      "1 word: `half3`: write `float3`: a `half` is a real 16-bit number on the stage's GPUs, too coarse for a place in the hall or a small divisor.",
      "2 word: `min16float2`: write `float2`: a `half` is a real 16-bit number on the stage's GPUs, too coarse for a place in the hall or a small divisor.",
      "3 word: `MaterialFloat`: write `float`: a `half` is a real 16-bit number on the stage's GPUs, too coarse for a place in the hall or a small divisor.",
      '3 word: `Pow2`: write `Square`, which the C++ calls it too (`FMath::Square`).',
    ]);
  });

  it('report a raw string of the C++ that does not say it holds HLSL, and one that takes a placeholder', () => {
    const found = shaderReports({
      'Source/Bar.cpp': 'TEXT(R"(\n\treturn Bar;\n)");\nFString::Printf(TEXT(R"hlsl(\n\treturn Act % 6 * %.1f * %4u;\n)hlsl"), Nits, Count);\nTEXT(R"({"Bar": 1})");',
    });

    assert.deepStrictEqual(found, [
      'Source/Bar.cpp:2 raw-text: this text is HLSL and does not say so, so no tool lays it out: open it with `R"hlsl(` and close it with `)hlsl"`.',
      'Source/Bar.cpp:5 raw-text: `%.1f` in HLSL that is laid out, which reads it as a remainder: hand the number to the expression as an input.',
      'Source/Bar.cpp:5 raw-text: `%4u` in HLSL that is laid out, which reads it as a remainder: hand the number to the expression as an input.',
    ]);
  });

  it('read the statements of a plain string of the C++, at the line it is written on', () => {
    const found = shaderReports({
      'Source/Bar.cpp': '\nText += FString::Printf(TEXT("float Sum = %f;\\nif (Low) return (int)%d;\\n"), Low, High);',
    });

    assert.deepStrictEqual(found, [
      'Source/Bar.cpp:2 local-const: nothing writes `Sum` after this: declare it `const`, as the C++ does its locals.',
      'Source/Bar.cpp:2 braces: the body of this `if` has no braces: write them, each on a line of its own.',
      "Source/Bar.cpp:2 cast: `(int)` is C's cast: write `int(…)`.",
    ]);
  });
});
