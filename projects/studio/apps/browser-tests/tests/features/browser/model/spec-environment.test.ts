import { assert, describe, it } from '@effect/vitest';

import { specEnvironment } from '#src/features/browser/model/spec-environment.ts';

describe('Spec environment', () => {
  it('gives a Playwright run the Site origin, its output folder and its own variables, and withholds the secrets of the caller', () => {
    const environment = specEnvironment('http://localhost:5173', '/results/case', {
      BROWSER_TESTS_PAGES: 'library',
    });

    assert.deepStrictEqual<{
      readonly [key: string]: string | undefined;
    }>(environment, {
      ANTHROPIC_API_KEY: undefined,
      BROWSER_TESTS_PAGES: 'library',
      BROWSER_TESTS_SITE_ORIGIN: 'http://localhost:5173',
      BROWSER_TESTS_SPEC_OUTPUT: '/results/case',
      GH_TOKEN: undefined,
      GITHUB_TOKEN: undefined,
    });
  });
});
