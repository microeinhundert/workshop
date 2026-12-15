import { assert, describe, it } from '@effect/vitest';
import { Array, Option, type Schema } from 'effect';

import { fieldOf, httpsUrl, lengthOf, matching, readText, textDiagnostics, type TextRule } from '#src/shared/model/text-field.ts';

/**
 * A required one-line field of at most ten characters.
 */
const TITLE: TextRule = {
  absent: 'missing',
  code: 'plugin_title',
  file: 'plugin.json',
  label: 'title',
  lines: 'one',
  maxLength: 10,
};

/**
 * An optional field that may span lines.
 */
const NOTES: TextRule = {
  absent: 'allowed',
  code: 'plugin_notes',
  file: 'plugin.json',
  label: 'notes',
  lines: 'many',
  maxLength: Number.POSITIVE_INFINITY,
};

/**
 * The codes a rule reports for a value.
 */
const codesOf = (rule: TextRule, value: Option.Option<Schema.Json>) => {
  return Array.map(textDiagnostics(rule, value), (diagnostic) => {
    return diagnostic.code;
  });
};

describe('Text fields', () => {
  it.each([
    {
      codes: [],
      name: 'a short line',
      value: Option.some('Recast'),
    },
    {
      codes: ['plugin_title_missing'],
      name: 'no value',
      value: Option.none(),
    },
    {
      codes: ['plugin_title_wrong_type'],
      name: 'a number',
      value: Option.some(7),
    },
    {
      codes: ['plugin_title_empty'],
      name: 'only whitespace',
      value: Option.some('  '),
    },
    {
      codes: ['plugin_title_too_long'],
      name: 'eleven characters',
      value: Option.some('Recast more'),
    },
    {
      codes: [],
      name: 'ten emoji counted as characters',
      value: Option.some('😀😀😀😀😀😀😀😀😀😀'),
    },
    {
      codes: ['plugin_title_character_unsupported'],
      name: 'a line break',
      value: Option.some('Re\ncast'),
    },
    {
      codes: ['plugin_title_character_unsupported'],
      name: 'a zero-width space',
      value: Option.some('Re\u200bcast'),
    },
    {
      codes: ['plugin_title_character_unsupported'],
      name: 'a line separator',
      value: Option.some('Re\u2028cast'),
    },
    {
      codes: [],
      name: 'a joined emoji',
      value: Option.some('👩\u200d💻'),
    },
  ])('reports $codes for $name in a required line', ({ codes, value }) => {
    assert.deepStrictEqual(codesOf(TITLE, value), codes);
  });

  it.each([
    {
      codes: [],
      name: 'no value',
      value: Option.none(),
    },
    {
      codes: [],
      name: 'paragraphs',
      value: Option.some('One.\n\nTwo.\r\n'),
    },
    {
      codes: ['plugin_notes_character_unsupported'],
      name: 'a bell',
      value: Option.some('One\u0007'),
    },
  ])('reports $codes for $name in optional notes', ({ codes, value }) => {
    assert.deepStrictEqual(codesOf(NOTES, value), codes);
  });

  it('reports an absent value as empty when the field is required and has no missing code', () => {
    const diagnostics = textDiagnostics(
      {
        ...TITLE,
        absent: 'empty',
      },
      Option.none(),
    );

    assert.deepStrictEqual(diagnostics, [
      {
        code: 'plugin_title_empty',
        file: 'plugin.json',
        message: 'title is required and must not be empty',
        severity: 'error',
      },
    ]);
  });

  it('names the length it found', () => {
    const diagnostics = textDiagnostics(TITLE, Option.some('Recast more'));
    assert.deepStrictEqual(
      Array.map(diagnostics, (diagnostic) => {
        return diagnostic.message;
      }),
      ['title must be at most 10 characters, not 11'],
    );
  });

  it.each([
    {
      codes: [],
      value: 'https://example.com/privacy',
    },
    {
      codes: ['plugin_notes_not_https'],
      value: 'http://example.com',
    },
    {
      codes: ['plugin_notes_not_https'],
      value: 'example.com',
    },
    {
      codes: ['plugin_notes_has_credentials'],
      value: 'https://user:secret@example.com',
    },
  ])('reports $codes for the URL $value', ({ codes, value }) => {
    const diagnostics = textDiagnostics(
      NOTES,
      Option.some(value),
      httpsUrl({
        credentials: 'has_credentials',
        scheme: 'not_https',
      }),
    );

    assert.deepStrictEqual(
      Array.map(diagnostics, (diagnostic) => {
        return diagnostic.code;
      }),
      codes,
    );
  });

  it('reports an absent required value with its own suffix', () => {
    const diagnostics = textDiagnostics(
      {
        ...TITLE,
        absent: 'required',
      },
      Option.none(),
    );

    assert.deepStrictEqual(
      Array.map(diagnostics, (diagnostic) => {
        return diagnostic.message;
      }),
      ['title is required'],
    );
    assert.strictEqual(diagnostics[0]?.code, 'plugin_title_required');
  });

  it('words the unsupported character message by the lines a field may span', () => {
    const one = textDiagnostics(TITLE, Option.some('a\nb'));
    const many = textDiagnostics(NOTES, Option.some('a\u0007'));

    assert.strictEqual(one[0]?.message, 'title must fit on one line and hold no control or invisible formatting characters');
    assert.strictEqual(many[0]?.message, 'notes must hold no control or invisible formatting characters');
  });

  it('counts characters, not UTF-16 units', () => {
    assert.strictEqual(lengthOf(''), 0);
    assert.strictEqual(lengthOf('ab'), 2);
    assert.strictEqual(lengthOf('😀😀'), 2);
  });

  it('reads the text of a field without problems', () => {
    assert.deepStrictEqual(readText(TITLE, Option.some('Recast')), {
      diagnostics: [],
      value: Option.some('Recast'),
    });
    assert.deepStrictEqual(readText(NOTES, Option.none()), {
      diagnostics: [],
      value: Option.none(),
    });
  });

  it('reads no text of a field with a problem', () => {
    const reading = readText(TITLE, Option.some('Recast more'));

    assert.strictEqual(reading.diagnostics.length, 1);
    assert.isTrue(Option.isNone(reading.value));
  });

  it('reads no text of a field its format refuses', () => {
    const digits = matching(/^\d+$/u, 'format', 'must be digits');
    const refused = readText(TITLE, Option.some('abc'), digits);
    const accepted = readText(TITLE, Option.some('123'), digits);

    assert.deepStrictEqual(
      Array.map(refused.diagnostics, (diagnostic) => {
        return diagnostic.code;
      }),
      ['plugin_title_format'],
    );
    assert.strictEqual(refused.diagnostics[0]?.message, 'title must be digits');
    assert.isTrue(Option.isNone(refused.value));
    assert.deepStrictEqual(accepted.value, Option.some('123'));
  });

  it('refuses an HTTPS URL without a host', () => {
    const check = httpsUrl({
      credentials: 'has_credentials',
      scheme: 'not_https',
    });

    assert.deepStrictEqual(check('https://example.com'), Option.none());
    assert.strictEqual(Option.getOrThrow(check('mailto:a@example.com')).suffix, 'not_https');
    assert.strictEqual(Option.getOrThrow(check('https://:pw@example.com')).suffix, 'has_credentials');
  });

  it('reads null as an absent field', () => {
    assert.isTrue(
      Option.isNone(
        fieldOf(
          {
            prompt: null,
          },
          'prompt',
        ),
      ),
    );
    assert.deepStrictEqual(
      fieldOf(
        {
          prompt: 'Hi',
        },
        'prompt',
      ),
      Option.some('Hi'),
    );
  });
});
