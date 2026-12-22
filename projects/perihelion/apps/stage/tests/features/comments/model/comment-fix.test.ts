import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, String } from 'effect';

import { fixedText } from '#src/features/comments/model/comment-fix.ts';
import { sourceOf } from '#src/features/comments/model/source-text.ts';
import { reportedRules } from '#tests/helpers/comment-reports.ts';
import { plainCode } from '#tests/helpers/plain-code.ts';

/**
 * A text after the fixer has gone over it.
 */
const fixed = (file: string, text: string) => {
  return fixedText(sourceOf(file, text));
};

/**
 * Words that run past the width of a comment line.
 */
const WIDE = String.repeat('the light that falls on the haze and ', 5);

describe('Comment fixer', () => {
  it('writes each doc comment as a block of its own under its indentation, its text wrapped at the width', () => {
    const words = 'the haze that hangs in the hall and ';

    const text = fixed(
      'Plume.h',
      unindent`
        namespace Perihelion
        {
        \t/** The stem's radius, metres. */
        \tconstexpr double StemRadius = 0.25;

        \t/** The cap's radius,
        \t * metres. */
        \tconstexpr double CapRadius = 0.5;

        \t/// The wind,
        \t/// metres a second.
        \tconstexpr double Wind = 1.0;

        \t// ${words}${words}${words}rain at night
        \t//
        \t// - one
        \tconstexpr double Rain = 1.0;
        }
      `,
    );

    assert.strictEqual(
      text,
      unindent`
        namespace Perihelion
        {
        \t/**
        \t * The stem's radius, metres.
        \t */
        \tconstexpr double StemRadius = 0.25;

        \t/**
        \t * The cap's radius,
        \t * metres.
        \t */
        \tconstexpr double CapRadius = 0.5;

        \t/**
        \t * The wind,
        \t * metres a second.
        \t */
        \tconstexpr double Wind = 1.0;

        \t/**
        \t * the haze that hangs in the hall and the haze that hangs in the hall and the haze that hangs in the hall and rain
        \t * at night
        \t *
        \t * - one
        \t */
        \tconstexpr double Rain = 1.0;
        }
      `,
    );
  });

  it('writes the summary of a C# doc comment without its tags, and the description of a shader as a block', () => {
    assert.strictEqual(fixed('Stage.Build.cs', '/// <summary>The runtime module.</summary>\npublic class Stage : ModuleRules\n{\n}\n'), '/**\n * The runtime module.\n */\npublic class Stage : ModuleRules\n{\n}\n');
    assert.strictEqual(fixed('StagePuff.ush', '#pragma once\n\n// A puff\n// of fog.\n\nfloat Puff;\n'), '#pragma once\n\n/**\n * A puff\n * of fog.\n */\n\nfloat Puff;\n');
  });

  it('wraps a wide comment inside a function in its own slashes, and leaves its other paragraphs, a table and an address as they are', () => {
    const words = 'the haze that hangs in the hall and ';
    const address = `https://example.com/${String.repeat('long/', 24)}`;

    const text = fixed(
      'Plume.cpp',
      unindent`
        void FPlume::Rise()
        {
        \t// ${words}${words}${words}rain at night
        \t// falls.
        \t//
        \t// Short lines
        \t// stay.
        \t// | a | table of one row that is as wide as this and wider still, which a wrapped line would break apart, so it stays |
        \t// ${address}
        \tLift(); // ${words}${words}${words}
        }
      `,
    );

    assert.strictEqual(
      text,
      unindent`
        void FPlume::Rise()
        {
        \t// the haze that hangs in the hall and the haze that hangs in the hall and the haze that hangs in the hall and rain
        \t// at night falls.
        \t//
        \t// Short lines
        \t// stay.
        \t// | a | table of one row that is as wide as this and wider still, which a wrapped line would break apart, so it stays |
        \t// ${address}
        \tLift(); // ${words}${words}${words}
        }
      `,
    );
  });

  it('leaves a comment it would break as it is: one whose text closes a block, one beside the code, and a wide one a backslash would carry over the next line', () => {
    const text = unindent`
      // The glob \`Source/**/*.h\`.
      constexpr int32 Files = 1;

      int32 Count = 0; /** How many. */
    `;

    assert.strictEqual(fixed('Plume.h', text), text);
    assert.deepStrictEqual(reportedRules('Plume.h', text), ['1 doc-form', '4 missing-doc', '4 doc-form']);

    const spliced = `void FPlume::Rise()\n{\n\t// ${String.repeat('the haze in the hall and ', 5)}\\ rain\n\tLift();\n}\n`;

    assert.strictEqual(fixed('Plume.cpp', spliced), spliced);
    assert.deepStrictEqual(reportedRules('Plume.cpp', spliced), ['3 comment-width']);
  });

  it('leaves the code below a C# comment that ends in a backslash as it is, since C# carries no line over', () => {
    const text = unindent`
      public class Stage
      {
      \t// The root of the build, C:\\
      \tpublic string Root;
      \tpublic string Other;
      }
    `;

    assert.strictEqual(plainCode('Stage.Build.cs', fixed('Stage.Build.cs', text)).code, plainCode('Stage.Build.cs', text).code);
    assert.deepStrictEqual(reportedRules('Stage.Build.cs', text), ['1 missing-doc', '3 doc-form', '5 missing-doc']);
  });

  it('leaves the text of a C# string as it is where it reads as a comment: a raw one, a verbatim one and one inside the braces of another', () => {
    const raw = `string Shader = """\n\t// ${WIDE}\n\t""";\n`;
    const verbatim = `string Path = @"C:\\\n// ${WIDE}\n";\n`;
    const nested = 'string Link = $"{Name("a")}: {Name("// b")}"; // The link.\n';

    assert.strictEqual(fixed('Stage.Build.cs', raw), raw);
    assert.strictEqual(fixed('Stage.Build.cs', verbatim), verbatim);
    assert.deepStrictEqual(plainCode('Stage.Build.cs', fixed('Stage.Build.cs', nested)), plainCode('Stage.Build.cs', nested));
    assert.deepStrictEqual(
      Array.map(sourceOf('Stage.Build.cs', nested).comments, ({ text }) => {
        return text;
      }),
      ['// The link.'],
    );
  });

  it('leaves the code a C++ comment takes along by a backslash where it is, white space behind the backslash or not', () => {
    const text = unindent`
      // The path C:\\
      constexpr int32 Taken = 1;
      constexpr int32 Beats = 4;
    `;

    const spaced = String.replace(text, '\\\n', '\\ \t\n');

    assert.strictEqual(fixed('Plume.h', text), text);
    assert.strictEqual(fixed('Plume.h', spaced), spaced);
  });

  it('leaves a comment that documents the code before it, by its mark, where it stands', () => {
    const text = 'constexpr int32 Beats = 4;\n///< The beats of a bar.\nconstexpr int32 Bars = 8;\n';

    assert.strictEqual(fixed('Plume.h', text), text);
    assert.deepStrictEqual(reportedRules('Plume.h', text), ['1 missing-doc', '2 doc-form', '3 missing-doc']);
  });

  it('keeps every word of a comment it lays out, a tag that only C# doc comments are written with included', () => {
    assert.strictEqual(fixed('Plume.h', '// Reads the <summary> tag.\nconstexpr int32 Tags = 1;\n'), '/**\n * Reads the <summary> tag.\n */\nconstexpr int32 Tags = 1;\n');
    assert.strictEqual(fixed('Plume.h', '//<beats> a bar.\nconstexpr int32 Beats = 4;\n'), '/**\n * <beats> a bar.\n */\nconstexpr int32 Beats = 4;\n');
  });
});
