import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { infoLanguage, isKnownLanguage } from '#src/shared/model/code-languages.ts';

describe('code languages', () => {
  it('knows the languages Highlights reads by name and alias, plain text and the package manager blocks, in any case', () => {
    const known = Array.filter(['ts', 'TypeScript', 'sh', 'text', 'npm', 'package-install', '', 'tsx2', 'nolang'], isKnownLanguage);

    assert.deepStrictEqual(known, ['ts', 'TypeScript', 'sh', 'text', 'npm', 'package-install']);
  });

  it('reads the language of an info string as its first word, before any meta', () => {
    assert.strictEqual(infoLanguage('ts title="harness.config.ts"'), 'ts');
    assert.strictEqual(infoLanguage('json{1,3}'), 'json');
    assert.strictEqual(infoLanguage('  sh  '), 'sh');
    assert.strictEqual(infoLanguage(''), '');
  });
});
