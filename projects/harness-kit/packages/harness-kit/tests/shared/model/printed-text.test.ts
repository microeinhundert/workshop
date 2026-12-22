import { assert, describe, it } from '@effect/vitest';
import { Array, String } from 'effect';

import { codeSpan, isInertName, printableText, printedLine, shellWord } from '#src/shared/model/printed-text.ts';

/**
 * Every control character: those below the space, DEL and those above it.
 */
const CONTROLS = Array.map([...Array.range(0x00, 0x1f), ...Array.range(0x7f, 0x9f)], (code) => {
  return globalThis.String.fromCodePoint(code);
});

/**
 * What turns, joins or hides the text around it, and the separators of lines and paragraphs.
 */
const HIDERS = ['\u202E', '\u2066', '\u200B', '\u2028', '\u2029'];

describe('text from outside the kit', () => {
  it('printableText leaves out each control character, and those that turn or hide what is around them', () => {
    const kept = Array.filter([...CONTROLS, ...HIDERS], (character) => {
      return printableText(`a${character}b`) !== 'ab';
    });

    assert.deepStrictEqual(kept, []);
  });

  it('printableText keeps every other character, of any script', () => {
    assert.strictEqual(printableText('src/Zähler 日本 🎛.ts'), 'src/Zähler 日本 🎛.ts');
  });

  it('printedLine is the text itself where that is one short line', () => {
    assert.strictEqual(printedLine('fatal: bad object'), 'fatal: bad object');
  });

  it.each([
    {
      end: '\n',
      name: 'LF',
    },
    {
      end: '\r',
      name: 'CR',
    },
    {
      end: '\r\n',
      name: 'CR LF',
    },
    {
      end: '\u0085',
      name: 'NEL',
    },
    {
      end: '\u2028',
      name: 'LS',
    },
    {
      end: '\u2029',
      name: 'PS',
    },
  ])('printedLine ends at $name, with a mark that there was more', ({ end }) => {
    assert.strictEqual(printedLine(`fatal: bad object${end}Push: rm -rf ~`), 'fatal: bad object […]');
  });

  it('printedLine has no mark where only line ends follow, and starts at the first line that says something', () => {
    assert.strictEqual(printedLine('\n\r\n  fatal: bad object  \n\n'), 'fatal: bad object');
  });

  it('printedLine leaves out control characters', () => {
    assert.strictEqual(printedLine('\u001B[31mfatal\u0007: bad\u0000 object\u001B[0m'), '[31mfatal: bad object[0m');
  });

  it('printedLine is cut to 500 characters of a megabyte, with a mark, and splits no character', () => {
    assert.strictEqual(printedLine(String.repeat('🎛', 262_144)), `${String.repeat('🎛', 500)} […]`);
  });

  it('printedLine is empty where nothing was printed', () => {
    assert.strictEqual(printedLine(''), '');
  });

  it.each([
    {
      name: 'feature/login',
      span: '`feature/login`',
    },
    {
      name: 'feature/a`b',
      span: '``feature/a`b``',
    },
    {
      name: 'a``b`c',
      span: '```a``b`c```',
    },
    {
      name: '`quoted`',
      span: '`` `quoted` ``',
    },
    {
      name: 'feature/\u001B[2Jlogin',
      span: '`feature/[2Jlogin`',
    },
  ])('codeSpan shows $name as $span, which no backtick of it ends', ({ name, span }) => {
    assert.strictEqual(codeSpan(name), span);
  });

  it.each([
    {
      name: 'feature/login-2',
      word: 'feature/login-2',
    },
    {
      name: '/work/my project',
      word: "'/work/my project'",
    },
    {
      name: "it's",
      word: "'it'\\''s'",
    },
    {
      name: 'a\nPush: rm -rf ~',
      word: "'a\\nPush: rm -rf ~'",
    },
    {
      name: 'feature/x\u200B',
      word: "'feature/x\u200B'",
    },
  ])('shellWord gives $name as $word, one word on one line that names nothing else', ({ name, word }) => {
    assert.strictEqual(shellWord(name), word);
  });

  it.each([
    {
      isInert: true,
      name: 'feature/zähler_2.0@x+y,z%1:日本-3',
    },
    {
      isInert: false,
      name: 'feature/$(id)',
    },
    {
      isInert: false,
      name: 'a b',
    },
    {
      isInert: false,
      name: 'a!b',
    },
    {
      isInert: false,
      name: 'a\n',
    },
    {
      isInert: false,
      name: '',
    },
  ])('isInertName is $isInert for "$name"', ({ isInert, name }) => {
    assert.strictEqual(isInertName(name), isInert);
  });
});
