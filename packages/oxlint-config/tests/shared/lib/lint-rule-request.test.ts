import { assert, describe, it } from '@effect/vitest';

import { diagnosticCode, lintRuleRequest, unknownCodes } from '#src/shared/lib/lint-rule-request.ts';

/**
 * The directory names of the linted packages a request is read against.
 */
const PACKAGES = ['site', 'ui', 'harness-kit'];

describe('the request of a lint:rule command line', () => {
  it('reads a rule with or without the plugin prefix as one diagnostic code', () => {
    assert.strictEqual(diagnosticCode('no-throw'), 'studio(no-throw)');
    assert.strictEqual(diagnosticCode('studio/no-throw'), 'studio(no-throw)');
  });

  it('reads several rules and packages in any order, naming each rule once', () => {
    assert.deepStrictEqual(lintRuleRequest(['no-throw', 'site', 'no-loops', 'ui', 'studio/no-throw'], PACKAGES), {
      codes: ['studio(no-throw)', 'studio(no-loops)'],
      packages: ['site', 'ui'],
    });
  });

  it('asks for every package when it names none', () => {
    assert.deepStrictEqual(lintRuleRequest(['no-throw'], PACKAGES), {
      codes: ['studio(no-throw)'],
      packages: [],
    });
  });

  it('names the codes of no known rule, such as a misspelled package', () => {
    const request = lintRuleRequest(['no-throw', 'sight'], PACKAGES);

    assert.deepStrictEqual(unknownCodes(request, ['no-throw', 'no-loops']), ['studio(sight)']);
  });
});
