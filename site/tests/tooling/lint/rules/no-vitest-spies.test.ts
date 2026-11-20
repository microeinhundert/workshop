import { ruleTester } from '#tests/helpers/rule-tester.ts';
import { noVitestSpies } from '#tooling/lint/rules/no-vitest-spies.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = { messageId: 'vitestSpy' };

ruleTester.run('studio/no-vitest-spies', noVitestSpies, {
  invalid: [
    { code: 'const fetch = vi.fn(answer);', errors: [ERROR] },
    { code: "const put = vi.spyOn(bucket, 'put');", errors: [ERROR] },
    { code: "vi.stubGlobal('fetch', worker);", errors: [ERROR] },
    { code: "vi.stubEnv('MODE', 'test');", errors: [ERROR] },
    { code: "const put = vi['spyOn'](bucket, 'put');", errors: [ERROR] },
  ],
  valid: ['const fetch = scriptedFetch(answer);', 'answerNext(bucket.puts, answer);', 'const mocked = vitest.mocked;', 'const spy = spies.fn;'],
});
