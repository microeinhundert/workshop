import { assert, describe, it } from '@effect/vitest';
import { Array, Option, pipe, Predicate, Schema, String } from 'effect';

import { findingsOf } from '#src/features/comments/model/comment-findings.ts';
import { fixedText } from '#src/features/comments/model/comment-fix.ts';
import { sourceOf } from '#src/features/sources/model/source-text.ts';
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

/**
 * What a line opens with: the frames of every form of comment, whole
 * and broken, and code that a comment documents or stands beside.
 */
const Opening = Schema.Literals([
  '/** ',
  '/**',
  ' * ',
  ' *',
  '* ',
  ' */',
  '*/',
  '// ',
  '//',
  '/// ',
  '/* ',
  '',
  'int32 Count = 0; ',
  'void Rise() ',
  'FPlume() : Count(1), Rate{2} ',
  'struct FPlume ',
  'namespace Show ',
  '#define X 1 ',
  'TEXT("',
  '#if X ',
  '#else',
  '#endif ',
  'UPROPERTY() ',
  'R"(',
  ')"; ',
  '"""',
  '@"',
  '/// <summary>',
  '///< ',
  '//<',
]);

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
  '<summary>',
  'größer als 2 µm',
  'left\tright',
]);

/**
 * Lines that belong together: a literal over several lines, one of which reads as a wide comment, a comment that a
 * backslash carries over the code below it, and a doc comment above a macro.
 */
const Snippet = Schema.Literals([
  `const TCHAR* Shader = TEXT(R"(\n\t// ${WIDE}\n)");`,
  `string Shader = """\n\t// ${WIDE}\n\t""";`,
  `string Path = @"C:\\\n// ${WIDE}\n";`,
  '\t// The root of the build, C:\\\n\tpublic string Root;',
  `/** ${WIDE} */\nUPROPERTY()\nint32 Count = 0;`,
  '#if X\nvoid Rise() {\n#else\nvoid Fall() {\n#endif\n}',
]);

/**
 * A line of a text that mixes comments and code: its indentation, its opening and its words.
 */
const Line = Schema.Struct({
  indent: Schema.Literals(['', '\t', '\t\t', '  ']),
  opening: Opening,
  words: Schema.Array(Word),
});

/**
 * A line, or lines that belong together, as text.
 */
const lineText = (line: string | typeof Line.Type) => {
  if (Predicate.isString(line)) {
    return line;
  }

  return pipe(line.indent, String.concat(line.opening), String.concat(Array.join(line.words, ' ')));
};

/**
 * The lines of a text joined.
 */
const joined = (lines: readonly (string | typeof Line.Type)[]) => {
  return pipe(lines, Array.map(lineText), Array.join('\n'));
};

/**
 * A text of one to ten lines or snippets, as many as the runner's size of 10 lets it grow to.
 */
const Lines = Schema.NonEmptyArray(Schema.Union([Line, Snippet]));

/**
 * A file in each language the fixer writes, and one that implements what a header declares.
 */
const FixedFile = Schema.Literals(['Plume.h', 'Plume.cpp', 'StagePuff.ush']);

/**
 * A file in any language the check reads.
 */
const CheckedFile = Schema.Literals([...FixedFile.literals, 'Stage.Build.cs']);

describe('Comment fixer over any text', () => {
  it.prop(
    'changes nothing on a second run, leaves the code, the directives and the words of every comment as they are, and leaves nothing it says it fixes',
    [Lines, FixedFile, Schema.Literals(['\n', '\r\n'])],
    ([lines, file, lineBreak]) => {
      const text = pipe(joined(lines), String.replaceAll('\n', lineBreak));
      const once = fixed(file, text);

      const left = Array.filter(findingsOf(sourceOf(file, once)), ({ fixable }) => {
        return Option.isSome(fixable);
      });

      assert.strictEqual(fixed(file, once), once);
      assert.deepStrictEqual(plainCode(once), plainCode(text));
      assert.deepStrictEqual(left, []);
    },
    {
      arbitrary: {
        // They reach every branch of the fixer that a thousand do, in a quarter of the time: a loaded machine takes
        // many times as long as an idle one, and Vitest ends a case after 5 s.
        runs: 250,
      },
    },
  );

  it.prop('finds and writes the same in a file whichever way its lines end', [Lines, CheckedFile], ([lines, file]) => {
    const text = `${joined(lines)}\n`;
    const windows = String.replaceAll(text, '\n', '\r\n');

    assert.deepStrictEqual(findingsOf(sourceOf(file, windows)), findingsOf(sourceOf(file, text)));
    assert.strictEqual(fixed(file, windows), String.replaceAll(fixed(file, text), '\n', '\r\n'));
  });
});
