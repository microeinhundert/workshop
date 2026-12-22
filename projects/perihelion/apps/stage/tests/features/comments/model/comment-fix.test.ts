import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, pipe, Schema, String } from 'effect';

import { findingsOf } from '#src/features/comments/model/comment-findings.ts';
import { fixedText } from '#src/features/comments/model/comment-fix.ts';
import { sourceOf } from '#src/features/comments/model/source-text.ts';
import { reportedRules } from '#tests/helpers/comment-reports.ts';

/**
 * A text after the fixer has gone over it.
 */
const fixed = (file: string, text: string) => {
  return fixedText(sourceOf(file, text));
};

/**
 * The code of a text: its words and marks without the comments and the white space between them.
 */
const codeOf = (file: string, text: string) => {
  return pipe(
    sourceOf(file, text).code,
    Array.map((token) => {
      return token.text;
    }),
  );
};

/**
 * What a line opens with: the frames of every form of comment, whole and broken, and code that a comment documents or
 * stands beside.
 */
const Opening = Schema.Literals(['/** ', '/**', ' * ', ' *', '* ', ' */', '*/', '// ', '//', '/// ', '/* ', '', 'int32 Count = 0; ', 'void Rise() ', 'struct FPlume ', 'namespace Show ', '#define X 1 ', 'TEXT("']);

/**
 * What a line goes on with: words of each length, the marks a wrapped line may start with, and pieces of code.
 */
const Word = Schema.Literals([
  'the',
  'haze',
  'a wide stretch of text about the light that falls on the haze from every head',
  `https://example.com/${String.repeat('long/', 24)}`,
  '- item',
  '1. ',
  '@return',
  '`a b`',
  '```',
  '| a | b |',
  '  two',
  '{',
  '}',
  ';',
  '"',
  '*/',
  '/*',
  '//',
  '\\',
]);

/**
 * A line of a text that mixes comments and code: its indentation, its opening and its words.
 */
const Line = Schema.Struct({
  indent: Schema.Literals(['', '\t', '\t\t', '  ']),
  opening: Opening,
  words: Schema.Array(Word),
});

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

  it.prop('changes nothing on a second run, leaves the code as it is, and leaves nothing it says it fixes', [Schema.NonEmptyArray(Line), Schema.Literals(['Plume.h', 'Plume.cpp', 'StagePuff.ush', 'Stage.Build.cs'])], ([lines, file]) => {
    const text = pipe(
      lines,
      Array.map(({ indent, opening, words }) => {
        return pipe(indent, String.concat(opening), String.concat(Array.join(words, ' ')));
      }),
      Array.join('\n'),
    );

    const once = fixed(file, text);

    assert.strictEqual(fixed(file, once), once);
    assert.deepStrictEqual(codeOf(file, once), codeOf(file, text));

    const left = Array.filter(findingsOf(sourceOf(file, once)), ({ isFixable }) => {
      return isFixable;
    });

    assert.deepStrictEqual(left, []);
  });
});
