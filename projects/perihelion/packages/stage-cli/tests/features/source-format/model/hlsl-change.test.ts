import { describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';

import { hlslChange } from '#src/features/source-format/model/hlsl-change.ts';

describe('HLSL change', () => {
  it('is none where two shaders differ in white space alone, within a directive and a comment as well', () => {
    const before = '#define  STAGE_BARS   8\n//A bar.\n/** Four\n *  beats. */\nfloat Bar(float Beat):SV_Target0{return Beat*.25;}';

    const after = unindent`
      #define STAGE_BARS 8
      // A bar.
      /** Four
       * beats. */
      float Bar(float Beat) : SV_Target0
      {
      \treturn Beat * .25;
      }
    `;

    const change = hlslChange('Shaders/Bar.ush', before, after);

    assertNone(change);
  });

  it.each([
    {
      after: 'Bar = 1.0;',
      before: 'Bar = 1.;',
      kind: 'a number written another way',
      said: {
        from: '1.',
        to: '1.0',
      },
    },
    {
      after: 'Bar = A--B;',
      before: 'Bar = A - -B;',
      kind: 'two operators run into one',
      said: {
        from: '-',
        to: '--',
      },
    },
    {
      after: 'StructuredBuffer<vector<float, 4>> Bars;',
      before: 'StructuredBuffer<vector<float, 4> > Bars;',
      kind: 'the closers of two template arguments run into a shift',
      said: {
        from: '>',
        to: '>>',
      },
    },
    {
      after: 'Bar = A < < 2;',
      before: 'Bar = A << 2;',
      kind: 'a shift taken apart',
      said: {
        from: '<<',
        to: '<',
      },
    },
    {
      after: 'Bar >>= 2;',
      before: 'Bar > >= 2;',
      kind: 'two comparisons run into a shift that assigns',
      said: {
        from: '>',
        to: '>>=',
      },
    },
    {
      after: '#define BAR(A) Bar # # A',
      before: '#define BAR(A) Bar ## A',
      kind: 'the paste of two tokens in a macro taken apart',
      said: {
        from: '#( define BAR ( A ) Bar ## # A',
        to: '#( define BAR ( A ) Bar # # A',
      },
    },
    {
      after: 'Bar = (A);',
      before: 'Bar = A;',
      kind: 'a bracket added',
      said: {
        from: 'A',
        to: '(',
      },
    },
    {
      after: 'Bar = A',
      before: 'Bar = A;',
      kind: 'a token lost at the end',
      said: {
        from: ';',
        to: '',
      },
    },
    {
      after: 'Bar = A;;',
      before: 'Bar = A;',
      kind: 'a token added at the end',
      said: {
        from: '',
        to: ';',
      },
    },
    {
      after: '#define BAR (8)',
      before: '#define BAR(8)',
      kind: 'a macro that loses its arguments',
      said: {
        from: '#( define BAR ( 8 )',
        to: '# define BAR ( 8 )',
      },
    },
    {
      after: '// Bars.',
      before: '// Bar.',
      kind: 'a comment that says something else',
      said: {
        from: '//Bar.',
        to: '//Bars.',
      },
    },
  ])('tells $kind', ({ after, before, said }) => {
    const change = hlslChange('Shaders/Bar.ush', `\n${before}`, `\n${after}`);

    assertSome(change, {
      ...said,
      line: 2,
    });
  });

  it('tells the change of a raw text of the C++ at its line, and none of the C++ around it', () => {
    const before = 'const TCHAR* Body = TEXT(R"hlsl(\n\treturn Bar;\n)hlsl");\nint32 Bars=8;';
    const after = 'const TCHAR* Body = TEXT(R"hlsl(\n\treturn Beat;\n)hlsl");\nint32 Bars = 4;';

    assertSome(hlslChange('Source/Bar.cpp', before, after), {
      from: 'Bar',
      line: 2,
      to: 'Beat',
    });
    assertNone(hlslChange('Source/Bar.cpp', before, 'const TCHAR* Body = TEXT(R"hlsl(return Bar;)hlsl");'));
  });

  it('is none in a language that holds no HLSL', () => {
    assertNone(hlslChange('Source/Stage.Build.cs', 'int Bars = 8;', 'int Bars = 4;'));
  });
});
