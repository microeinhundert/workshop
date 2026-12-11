import { assert, describe, it } from '@effect/vitest';

import { bracedPlaceholders, filledPlaceholders, mentionsPlaceholder, placeholdersIn, unknownPlaceholders } from '#src/features/config/model/hint-placeholders.ts';

describe('Hint placeholders', () => {
  it('lists the placeholders of a text in order, each once, leaving out braces that hold no name', () => {
    assert.deepStrictEqual(placeholdersIn('{path}: {command} {path} {} {1st} {a-b}'), ['path', 'command']);
  });

  it('names the placeholders a text holds that are not known, and tells whether it holds one', () => {
    assert.deepStrictEqual(unknownPlaceholders('Move {subject} out of {folder} and {path}.', ['entry', 'subject']), ['folder', 'path']);
    assert.deepStrictEqual([mentionsPlaceholder('on {branch}', 'branch'), mentionsPlaceholder('on {branch}', 'path')], [true, false]);
  });

  it('names placeholders in braces, joined by commas', () => {
    assert.strictEqual(bracedPlaceholders(['config', 'entry']), '{config}, {entry}');
  });

  it('fills each placeholder with its value, and one without a value with nothing', () => {
    const filled = filledPlaceholders('Delete {subject} ({entry}){missing}.', {
      entry: 'secrets',
      subject: '.env',
    });

    assert.strictEqual(filled, 'Delete .env (secrets).');
  });

  it('fills every placeholder in one pass, so a filled value that holds a placeholder or a replacement pattern stays as it is', () => {
    const filled = filledPlaceholders('{subject} of {entry}', {
      entry: 'secrets',
      subject: 'notes/{entry} $& $1.md',
    });

    assert.strictEqual(filled, 'notes/{entry} $& $1.md of secrets');
  });
});
