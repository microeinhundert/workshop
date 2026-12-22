import { assert, describe, it } from '@effect/vitest';
import { Array, MutableRef, pipe, String } from 'effect';

import { namedDocuments } from '#src/features/comments/model/document-paths.ts';
import { outlineOf } from '#src/features/comments/model/source-declarations.ts';
import { sourceOf } from '#src/features/comments/model/source-text.ts';
import { templateAngles } from '#src/features/comments/model/template-angles.ts';
import { reports } from '#tests/helpers/comment-reports.ts';
import { declaredNames } from '#tests/helpers/declared-names.ts';

/**
 * How many times the reading of a file's declarations reads what one of its tokens says, for each token it has.
 */
const readsPerToken = (file: string, text: string) => {
  const reads = MutableRef.make(0);
  const source = sourceOf(file, text);

  const code = Array.map(source.code, (token) => {
    return {
      ...token,
      get text() {
        MutableRef.increment(reads);

        return token.text;
      },
    };
  });

  outlineOf({
    ...source,
    angles: templateAngles(code),
    code,
  });

  return MutableRef.get(reads) / Array.length(source.code);
};

/**
 * A text of a table of bits, each the next power of two, and an enumeration of as many.
 */
const bits = (count: number) => {
  const values = Array.makeBy(count, (bit) => {
    return `1 << ${bit}`;
  });

  const comparisons = Array.makeBy(count, (bit) => {
    return `Bit < ${bit}`;
  });

  return `constexpr int32 Bits[] = {${Array.join(values, ', ')}};\nenum class EBit\n{\n\tOne = ${Array.join(values, ' | ')},\n\tTwo = ${Array.join(comparisons, ' || ')},\n};\n`;
};

describe('Source declarations of large and deep sources', () => {
  it('reads a declaration behind any number of macros and template parameters', () => {
    assert.deepStrictEqual(declaredNames('Deep.h', `${String.repeat('UPROPERTY() ', 20_000)}int32 Beats;\n`), ['1 Beats']);
  });

  it('says from which line on a file is nested too deep to read, and reads what stands beside it', () => {
    const nested = `constexpr int32 Before = 1;\n${String.repeat('namespace A\n{\n', 5000)}constexpr int32 Deep = 1;\n${String.repeat('}\n', 5000)}constexpr int32 After = 1;\n`;

    assert.deepStrictEqual(reports('Deep.h', nested), [
      '1 missing-doc: `Before` has no doc comment: say what it is or does in a block above it, `/**`, ` * …`, ` */`.',
      '130 unreadable: the code is nested more than 64 blocks deep from here, so what lies in it is not checked.',
      '15003 missing-doc: `After` has no doc comment: say what it is or does in a block above it, `/**`, ` * …`, ` */`.',
    ]);
  });

  it('looks at each token no more often in a table of many shifts and comparisons than in one of few', () => {
    const few = readsPerToken('Bits.h', bits(50));
    const many = readsPerToken('Bits.h', bits(4000));

    assert.isBelow(many, few * 1.5);
  });

  it('reads a comment of one word of a million characters', () => {
    const word = pipe('data/blob-', String.repeat(100_000));

    assert.deepStrictEqual(reports('Blob.h', `/**\n * ${word}\n */\nconstexpr int32 Blob = 1;\n`), []);
  });

  it('looks for the documents a comment names behind two hundred thousand blanks', () => {
    const text = `// The haze${String.repeat(' ', 200_000)}docs/haze.md\n`;

    assert.deepStrictEqual(
      Array.map(namedDocuments(sourceOf('Haze.h', text)), ({ path }) => {
        return path;
      }),
      ['docs/haze.md'],
    );
  });
});
