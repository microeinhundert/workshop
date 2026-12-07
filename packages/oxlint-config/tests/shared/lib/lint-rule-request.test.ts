import { assert, describe, it } from '@effect/vitest';
import { Effect, String } from 'effect';

import { diagnosticCode, enabledCodes, lintRuleRequest, unknownCodes } from '#src/shared/lib/lint-rule-request.ts';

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
    assert.strictEqual(diagnosticCode('acme/no-bare-ignore-in-client-module'), 'acme(no-bare-ignore-in-client-module)');
  });

  it('names an unknown house rule and a project plugin rule no linted package turns on, such as a misspelled one', () => {
    const request = lintRuleRequest(['acme/no-bare-ignore-in-client-module', 'acme/typo', 'no-throw', 'house/sight'], PACKAGES);

    assert.deepStrictEqual(unknownCodes(request, ['no-throw'], ['acme(no-bare-ignore-in-client-module)']), ['acme(typo)', 'house(sight)']);
  });

  it('reads several rules and packages in any order, naming each rule once', () => {
    assert.deepStrictEqual(lintRuleRequest(['no-throw', '@microeinhundert/site', 'no-loops', '@microeinhundert/ui', 'house/no-throw'], PACKAGES), {
      codes: ['house(no-throw)', 'house(no-loops)'],
      packages: ['@microeinhundert/site', '@microeinhundert/ui'],
      progress: false,
    });
  });

  it('asks for every package when it names none', () => {
    assert.deepStrictEqual(lintRuleRequest(['no-throw'], PACKAGES), {
      codes: ['house(no-throw)'],
      packages: [],
      progress: false,
    });
  });

  it('prints the progress of the run only when --progress is given, and takes the flag for no rule or package', () => {
    const request = lintRuleRequest(['--progress', 'no-throw', '@microeinhundert/site'], PACKAGES);

    assert.deepStrictEqual(request, {
      codes: ['house(no-throw)'],
      packages: ['@microeinhundert/site'],
      progress: true,
    });
    assert.deepStrictEqual(unknownCodes(request, ['no-throw'], []), []);
  });

  it('names the codes of no known rule, such as a misspelled package', () => {
    const request = lintRuleRequest(['no-throw', 'sight'], PACKAGES);

    assert.deepStrictEqual(unknownCodes(request, ['no-throw', 'no-loops'], []), ['house(sight)']);
  });

  it.effect('reads the namespaced rules a printed configuration turns on, in its rules and its overrides', () => {
    return Effect.gen(function* () {
      const printed = String.trim(`
        {
          "plugins": ["typescript"],
          "rules": { "acme/everywhere": "deny", "acme/never": "allow", "typescript/array-type": "warn" },
          "overrides": [{ "files": ["src/**"], "rules": { "acme/only-in-src": ["deny", {}], "acme/turned-off-here": "allow" } }]
        }
      `);

      const codes = yield* enabledCodes(printed);

      assert.sameMembers([...codes], ['acme(only-in-src)', 'acme(everywhere)', 'typescript(array-type)']);
    });
  });
});
