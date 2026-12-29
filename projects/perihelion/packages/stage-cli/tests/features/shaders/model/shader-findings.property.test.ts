import { assert, describe, it } from '@effect/vitest';
import { Array, Number, pipe, Schema, String } from 'effect';

import { shaderFindings } from '#src/features/shaders/model/shader-findings.ts';
import { hlslTexts } from '#src/features/sources/model/hlsl-texts.ts';

/**
 * The pieces of a shader the rules look for, each alone, so that a text of them breaks off
 * anywhere: brackets without their pair, statements without their end, a name without its type.
 * Three of them are names, which stand more often in a shader than any one word of the language.
 */
const Piece = Schema.Literals([
  '(',
  ')',
  '[',
  ']',
  '{',
  '}',
  '<',
  '>',
  '.',
  ',',
  ';',
  '?',
  ':',
  '=',
  '++',
  '%',
  'if',
  'else',
  'do',
  'while',
  'for',
  'return',
  'struct',
  'const',
  'float',
  'Bar',
  'StageBar',
  'bBar',
  'UNROLL',
  '1.0f',
  '.1f',
  '// a reason\n',
  '/** the bars */\n',
  '\n#define BAR 1\n',
  '\n#include "Bar.ush"\n',
  '\n#if BAR\n',
  '\n',
]);

/**
 * The most pieces of a text.
 */
const LONGEST = 60;

/**
 * A text of a few dozen pieces.
 */
const Pieces = Schema.Array(Piece).check(Schema.isMinLength(30), Schema.isMaxLength(LONGEST));

describe('Shader findings over any text', () => {
  it.prop(
    'read a text to its end wherever it breaks off, each finding on a line of it',
    [Pieces],
    ([pieces]) => {
      const text = Array.join(pieces, ' ');
      const last = pipe(text, String.split('\n'), Array.length);
      const texts = [...hlslTexts('Shaders/StageBar.ush', text), ...hlslTexts('Source/Bar.cpp', `R"hlsl(${text})hlsl"`)];

      const astray = Array.filter(shaderFindings(texts), ({ line }) => {
        return !Number.between(line, {
          maximum: last,
          minimum: 1,
        });
      });

      assert.deepStrictEqual(astray, []);
    },
    {
      arbitrary: {
        runs: 500,
        // The runner lets an array grow to its size alone, which is 10 where none is given.
        size: LONGEST,
      },
    },
  );
});
