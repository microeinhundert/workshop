import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { String } from 'effect';

import { fixedText } from '#src/features/comments/model/comment-fix.ts';
import { sourceOf } from '#src/features/sources/model/source-text.ts';
import { reasons, reportedRules } from '#tests/helpers/comment-reports.ts';

/**
 * A text after the fixer has gone over it.
 */
const fixed = (file: string, text: string) => {
  return fixedText(sourceOf(file, text));
};

describe('Comment fixer', () => {
  it('writes each doc comment as a block of its own under its indentation, its text balanced within the width', () => {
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
        \t * The cap's radius, metres.
        \t */
        \tconstexpr double CapRadius = 0.5;

        \t/**
        \t * The wind,
        \t * metres a second.
        \t */
        \tconstexpr double Wind = 1.0;

        \t/**
        \t * the haze that hangs in the hall and the haze that hangs in the
        \t * hall and the haze that hangs in the hall and rain at night
        \t *
        \t * - one
        \t */
        \tconstexpr double Rain = 1.0;
        }
      `,
    );
  });

  it('writes the description of a shader as a block', () => {
    assert.strictEqual(fixed('StagePuff.ush', '#pragma once\n\n// A puff\n// of fog.\n\nfloat Puff;\n'), '#pragma once\n\n/**\n * A puff\n * of fog.\n */\n\nfloat Puff;\n');
  });

  it('wraps a wide comment inside a function in its own slashes, and leaves a table and an address as they are', () => {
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
        \t// the haze that hangs in the hall and the haze that hangs in the
        \t// hall and the haze that hangs in the hall and rain at night falls.
        \t//
        \t// Short lines stay.
        \t// | a | table of one row that is as wide as this and wider still, which a wrapped line would break apart, so it stays |
        \t// ${address}
        \tLift(); // ${words}${words}${words}
        }
      `,
    );
  });

  it('balances a paragraph that ends in a stray word', () => {
    const text = fixed('Plume.h', '/**\n * The haze that hangs in the hall and under the roof of the arena, where the wind that the crowd makes moves it to the\n * back.\n */\nconstexpr double Haze = 1.0;\n');

    assert.strictEqual(text, '/**\n * The haze that hangs in the hall and under the roof of the arena,\n * where the wind that the crowd makes moves it to the back.\n */\nconstexpr double Haze = 1.0;\n');
  });

  it('leaves a comment it would break as it is, and has the check say why: one whose text closes a block, one beside the code, and a wide one a backslash would carry over the next line', () => {
    const text = unindent`
      // The glob \`Source/**/*.h\`.
      constexpr int32 Files = 1;

      int32 Count = 0; /** How many. */
    `;

    assert.strictEqual(fixed('Plume.h', text), text);
    assert.deepStrictEqual(reasons('Plume.h', text), ['its text would end the block, or ends a line in a backslash', 'a person has to tell what it documents']);

    const spliced = `void FPlume::Rise()\n{\n\t// ${String.repeat('the haze in the hall and ', 5)}\\ rain\n\tLift();\n}\n`;

    assert.strictEqual(fixed('Plume.cpp', spliced), spliced);
    assert.deepStrictEqual(reasons('Plume.cpp', spliced), ['a break after its backslash would carry the comment over the next line']);
  });

  it('writes a wide comment in slashes that documents a declaration as a block, a word that ends in a backslash or not, and has the check give no reason against it', () => {
    const text = `// The beats of \\ ${String.repeat('the haze in the hall and ', 5)}rain.\nconstexpr int32 Beats = 4;\n`;

    assert.deepStrictEqual(reportedRules('Plume.h', text), ['1 doc-form', '1 comment-width']);
    assert.deepStrictEqual(reasons('Plume.h', text), []);
    assert.deepStrictEqual(reportedRules('Plume.h', fixed('Plume.h', text)), []);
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

  it('keeps every word of a comment it lays out, a tag in it included', () => {
    assert.strictEqual(fixed('Plume.h', '// Reads the <summary> tag.\nconstexpr int32 Tags = 1;\n'), '/**\n * Reads the <summary> tag.\n */\nconstexpr int32 Tags = 1;\n');
    assert.strictEqual(fixed('Plume.h', '//<beats> a bar.\nconstexpr int32 Beats = 4;\n'), '/**\n * <beats> a bar.\n */\nconstexpr int32 Beats = 4;\n');
  });
});
