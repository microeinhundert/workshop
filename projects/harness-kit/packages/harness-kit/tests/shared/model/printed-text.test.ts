import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Array, Boolean, Effect, Option, pipe, Schema, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { codeSpan, commandSpan, isInertName, printedLine, shellWord, shownName } from '#src/shared/model/printed-text.ts';

/**
 * The characters of the given code points, first and last included.
 */
const charactersFrom = (first: number, last: number) => {
  return Array.map(Array.range(first, last), (code) => {
    return globalThis.String.fromCodePoint(code);
  });
};

/**
 * The characters no printed name holds, by what they are.
 */
const LOST = [
  {
    characters: charactersFrom(0x00, 0x1f),
    what: 'a control character below the space',
  },
  {
    characters: ['\u007F'],
    what: 'DEL',
  },
  {
    characters: charactersFrom(0x80, 0x9f),
    what: 'a control character above DEL',
  },
  {
    characters: ['\u2028', '\u2029'],
    what: 'a separator of lines or paragraphs',
  },
  {
    characters: ['\u200E', '\u200F', '\u061C', ...charactersFrom(0x20_2a, 0x20_2e), ...charactersFrom(0x20_66, 0x20_69)],
    what: 'a mark of direction',
  },
  {
    characters: ['\u200B', '\u2060', '\uFEFF', '\u00AD'],
    what: 'a character of no width',
  },
  {
    characters: charactersFrom(0xe_00_20, 0xe_00_7f),
    what: 'a tag character',
  },
  {
    characters: ['\uD83C', '\uDF9B'],
    what: 'half a surrogate pair',
  },
];

/**
 * The two joiners, which a name in Persian and an emoji of several need.
 */
const JOINERS = ['\u200C', '\u200D'];

/**
 * The characters a shell reads as something else than themselves somewhere, and those kept out of a template with
 * them: a blank, a joiner, a mark that joins the letter before it, an emoji.
 */
const NOT_INERT = ['$', '`', '"', "'", '\\', ';', '&', '|', '<', '>', '*', '?', '[', ']', '~', '#', '=', '{', '}', '^', '(', ')', '!', ' ', '\t', '\n', ...JOINERS, '\u0301', '🎛'];

/**
 * Characters that mean nothing to a shell anywhere.
 */
const INERT = ['a', 'Z', '7', 'ä', '日', '.', '_', '/', '@', '+', ',', '%', ':', '-'];

/**
 * Characters that decide whether a name is one word of a shell as it stands, in quotes or not at all, beside plain
 * ones.
 */
const WordCharacter = Schema.Literals(['$', '`', '"', "'", '\\', ';', '&', '|', '<', '>', '*', '?', '[', ']', '~', '#', '=', '{', '}', '(', ')', '!', ' ', '-', '+', 'a', 'ä', '日', '🎛', '\u00A0', '\u200D', '\n', '\u001B', '\u0085', '\u202E']);

/**
 * The characters of {@link WordCharacter} that no word holds.
 */
const LOST_FROM_WORD = ['\n', '\u001B', '\u0085', '\u202E'];

/**
 * The characters a name put into a template may hold, beside a few that would have a meaning there.
 */
const TemplateCharacter = Schema.Literals(['a', 'ä', '日', '.', '_', '/', '@', '+', ',', '%', ':', '-', '$', '`', '\\', '~', '=', ' ']);

/**
 * Up to 40 names of up to 8 of the given characters, each name by its characters.
 */
const namesOf = (character: Schema.Codec<string>) => {
  return pipe(Schema.Array(character), Schema.check(Schema.isMaxLength(8)), Schema.Array, Schema.check(Schema.isMaxLength(40)));
};

/**
 * Runs a script in `sh` and gives the parts it printed, each ended by a NUL character.
 */
const printedParts = Effect.fnUntraced(function* (script: string) {
  const { stdout } = yield* runProcess(
    ChildProcess.make('sh', ['-s'], {
      forceKillAfter: PROCESS_GRACE,
      stdin: Stream.encodeText(Stream.make(script)),
    }),
  );

  return pipe(stdout, String.split('\0'), Array.dropRight(1));
});

/**
 * The line of a script that prints some words, each ended by a NUL character; nothing for none.
 */
const printing = (words: readonly string[]) => {
  if (Array.isReadonlyArrayEmpty(words)) {
    return '';
  }

  return `printf '%s\\0' ${Array.join(words, ' ')}\n`;
};

layer(NodeServices.layer)('text from outside the kit', (it) => {
  it.each(LOST)('marks $what in a name a sentence shows, gives no word for it and puts it in no template', ({ characters }) => {
    const kept = Array.filter(characters, (character) => {
      const name = `a${character}b`;

      return Boolean.some([shownName(name) !== 'a\uFFFDb', codeSpan(name) !== '`a\uFFFDb`', Option.isSome(shellWord(name)), isInertName(name)]);
    });

    assert.deepStrictEqual(kept, []);
  });

  it.each(LOST)('printedLine leaves out $what', ({ characters }) => {
    const kept = Array.filter(characters, (character) => {
      return !Array.contains(['ab', 'a […]'], printedLine(`a${character}b`));
    });

    assert.deepStrictEqual(kept, []);
  });

  it('printedLine keeps letters of any script, an emoji and the joiners in them', () => {
    assert.strictEqual(printedLine('src/Zähler 日本 نمی\u200Cدانم 👩\u200D💻.ts'), 'src/Zähler 日本 نمی\u200Cدانم 👩\u200D💻.ts');
  });

  it('keeps the joiners in a name and in its word', () => {
    const name = '/work/نمی\u200Cدانم/👩\u200D💻';

    assert.strictEqual(shownName(name), name);
    assertSome(shellWord(name), `'${name}'`);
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
  ])('codeSpan and commandSpan show $name as $span, which no backtick of it ends', ({ name, span }) => {
    assert.strictEqual(codeSpan(name), span);
    assert.strictEqual(commandSpan(name), span);
  });

  it('commandSpan changes no character of a command', () => {
    assert.strictEqual(commandSpan("git -C '/work/👩\u200D💻/repo' status"), "`git -C '/work/👩\u200D💻/repo' status`");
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
  ])('shellWord gives $name as $word', ({ name, word }) => {
    assertSome(shellWord(name), word);
  });

  it('shellWord gives none for a name with a line feed, whose escape would name another', () => {
    assertNone(shellWord('/state/a\nb'));
  });

  it.effect.prop('a shell reads the word of any name as that name, byte for byte, and there is none only for a character that is lost', [namesOf(WordCharacter)], ([texts]) => {
    return Effect.gen(function* () {
      const names = Array.map(texts, Array.join(''));

      const wordable = Array.filter(names, (name) => {
        return !Array.some(LOST_FROM_WORD, (character) => {
          return pipe(name, String.includes(character));
        });
      });

      const words = Array.getSomes(Array.map(names, shellWord));
      const parts = yield* printedParts(printing(words));

      assert.deepStrictEqual(parts, wordable);
    });
  });

  it.each(
    Array.map(NOT_INERT, (character) => {
      return {
        character,
      };
    }),
  )('isInertName refuses a name with "$character" in it', ({ character }) => {
    assert.isFalse(isInertName(`a${character}b`));
  });

  it.each(
    Array.map(INERT, (character) => {
      return {
        character,
      };
    }),
  )('isInertName takes a name with "$character" in it', ({ character }) => {
    assert.isTrue(isInertName(`a${character}b`));
  });

  it.each([
    {
      name: '',
    },
    {
      name: '--force',
    },
    {
      name: '+main',
    },
    {
      name: '@',
    },
    {
      name: 'a\n',
    },
  ])('isInertName refuses "$name", which a command would take for something else', ({ name }) => {
    assert.isFalse(isInertName(name));
  });

  it.effect.prop('a shell leaves a name isInertName takes as it is: bare, in double quotes and in a here-document', [namesOf(TemplateCharacter)], ([texts]) => {
    return Effect.gen(function* () {
      const written = Array.map(texts, Array.join(''));
      const names = Array.filter(written, isInertName);

      const quoted = Array.map(names, (name) => {
        return `"${name}"`;
      });

      const documents = Array.map(names, (name) => {
        return `cat <<END | tr '\\n' '\\0'\n${name}\nEND\n`;
      });

      const parts = yield* printedParts(Array.join([printing(names), printing(quoted), ...documents], ''));

      assert.deepStrictEqual(parts, [...names, ...names, ...names]);
    });
  });
});
