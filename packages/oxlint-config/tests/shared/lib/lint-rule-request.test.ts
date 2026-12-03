import { assert, describe, it } from '@effect/vitest';

import { diagnosticCode, lintRuleRequest, unknownCodes } from '#src/shared/lib/lint-rule-request.ts';

/**
 * The directory names of the linted packages a request is read against.
 */
const PACKAGES = ['@microeinhundert/site', '@microeinhundert/ui', '@microeinhundert/kit'];

describe('the request of a lint:rule command line', () => {
  it('reads a rule with or without the plugin prefix as one diagnostic code', () => {
    assert.strictEqual(diagnosticCode('no-throw'), 'house(no-throw)');
    assert.strictEqual(diagnosticCode('house/no-throw'), 'house(no-throw)');
  });

  it('reads the rule of a project plugin by its own namespace', () => {
    assert.strictEqual(diagnosticCode('studio/no-bare-ignore-in-client-module'), 'studio(no-bare-ignore-in-client-module)');
  });

  it('leaves the rules of a project plugin to the packages that load it, naming only unknown house rules', () => {
    const request = lintRuleRequest(['studio/no-bare-ignore-in-client-module', 'no-throw', 'house/sight'], PACKAGES);

    assert.deepStrictEqual(unknownCodes(request, ['no-throw']), ['house(sight)']);
  });

  it('reads several rules and packages in any order, naming each rule once', () => {
    assert.deepStrictEqual(lintRuleRequest(['no-throw', '@microeinhundert/site', 'no-loops', '@microeinhundert/ui', 'house/no-throw'], PACKAGES), {
      codes: ['house(no-throw)', 'house(no-loops)'],
      packages: ['@microeinhundert/site', '@microeinhundert/ui'],
    });
  });

  it('asks for every package when it names none', () => {
    assert.deepStrictEqual(lintRuleRequest(['no-throw'], PACKAGES), {
      codes: ['house(no-throw)'],
      packages: [],
    });
  });

  it('names the codes of no known rule, such as a misspelled package', () => {
    const request = lintRuleRequest(['no-throw', 'sight'], PACKAGES);

    assert.deepStrictEqual(unknownCodes(request, ['no-throw', 'no-loops']), ['house(sight)']);
  });
});
