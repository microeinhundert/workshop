import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array } from 'effect';

import { hlslTexts, lineIn, placeholdersIn } from '#src/features/sources/model/hlsl-texts.ts';

/**
 * The HLSL a file holds, each text as its kind, the line it starts on and what it says.
 */
const held = (file: string, text: string) => {
  return Array.map(hlslTexts(file, text), ({ kind, line, source }) => {
    return `${line} ${kind}: ${source.text}`;
  });
};

describe('HLSL texts', () => {
  it('are a shader as a whole, and none of a build file or a document', () => {
    assert.deepStrictEqual(held('Shaders/Bar.usf', 'float Bar;'), ['1 file: float Bar;']);
    assert.deepStrictEqual(held('Source/Stage.Build.cs', 'string Body = "return Bar;";'), []);
    assert.deepStrictEqual(held('README.md', 'return Bar;'), []);
  });

  it('are the raw strings of the C++ that say so, and the plain ones that hold statements or directives', () => {
    const texts = held(
      'Source/Bar.cpp',
      unindent`
        const TCHAR* Body = TEXT(R"hlsl(return Bar;)hlsl");
        const TCHAR* Json = TEXT(R"({"Bar": 1};)");
        Text += TEXT("FStageBars Bars;\\nBars.Count = int(Count);\\n");
        Text += FString::Printf(TEXT("Bars.Vectors[%d] = %s;\\n"), Index, *Name);
        Text += FString::Printf(TEXT("#if STAGE_BARS != %d\\n#error the bars do not match\\n#endif\\n"), Bars);
        Text += FString::Printf(TEXT("const float3 Middle = float3(0.0, %.1f, 0.0);\\nfloat3 Sum = 0.0;\\n"), Height);
        Text += TEXT("return Sum * Level;");
      `,
    );

    assert.deepStrictEqual(texts, [
      '1 raw: return Bar;',
      '3 string: FStageBars Bars;\nBars.Count = int(Count);\n',
      '4 string: Bars.Vectors[Printed] = Printed;\n',
      '5 string: #if STAGE_BARS != Printed\n#error the bars do not match\n#endif\n',
      '6 string: const float3 Middle = float3(0.0, Printed, 0.0);\nfloat3 Sum = 0.0;\n',
      '7 string: return Sum * Level;',
    ]);
  });

  it('are none of the strings that only end as a statement does, or hold a part of one', () => {
    const texts = held('Source/Bar.cpp', 'Log(TEXT("For measurements only: 1 for the bars, 2 for the beats;"), TEXT(";"), TEXT("%s<%d:%s;"), TEXT("return Bar"), TEXT("Bar.Beats"), TEXT("return a bar;\\nand no more"));');

    assert.deepStrictEqual(texts, []);
  });

  it.each([
    {
      placeholders: ['%d', '%s', '%u', '%f', '%i', '%x'],
      text: 'return %d + %s * %u - %f / %i + %x;',
    },
    {
      placeholders: ['%.1f', '%5.2f', '%-4d', '%03u', '%*d', '%lld', '%hs', '%e'],
      text: 'return %.1f + %5.2f + %-4d + %03u + %*d + %lld + %hs + %e;',
    },
    {
      placeholders: ['%d', '%s'],
      text: 'return Bar%dBeats + Bar%s_Beats;',
    },
    {
      placeholders: ['%%'],
      text: 'return Act %% 6;',
    },
    {
      placeholders: ['%d'],
      text: '#define BAR(Act) Act*%d\nreturn BAR(6);',
    },
    {
      placeholders: [],
      text: 'return Act % 6 + Act%6 + Act%Bars + Act%BAR_COUNT + Act%float(Bars) + Act%uint(4) + Act%0x1f + Act%1e-4 + Act % d; // 50%d',
    },
  ])('hold the placeholders $placeholders of a text to be printed, where they are raw', ({ placeholders, text }) => {
    const found = Array.flatMap(hlslTexts('Source/Bar.cpp', `TEXT(R"hlsl(${text})hlsl")`), placeholdersIn);

    const named = Array.map(found, (placeholder) => {
      return placeholder.text;
    });

    assert.deepStrictEqual(named, placeholders);
  });

  it('hold no placeholder where nothing prints them, in a shader and in a plain string, whose placeholders are named', () => {
    const texts = [...hlslTexts('Shaders/Bar.ush', 'float Bar = Act%4u;'), ...hlslTexts('Source/Bar.cpp', 'TEXT("return %d;")')];

    assert.deepStrictEqual(Array.flatMap(texts, placeholdersIn), []);
  });

  it('stand on the lines of their file, a plain string on the one it is written on', () => {
    const texts = hlslTexts('Source/Bar.cpp', '\nText = TEXT(R"hlsl(\nreturn Bar;\n)hlsl");\nText += TEXT("Bars.Count = 1;\\nBars.Beats = 4;\\n");');

    const lines = Array.map(texts, (text) => {
      return Array.map(text.source.code, (token) => {
        return `${lineIn(text, token)} ${token.text}`;
      });
    });

    assert.deepStrictEqual(lines, [
      ['3 return', '3 Bar', '3 ;'],
      ['5 Bars', '5 .', '5 Count', '5 =', '5 1', '5 ;', '5 Bars', '5 .', '5 Beats', '5 =', '5 4', '5 ;'],
    ]);
  });
});
