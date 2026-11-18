import { ruleTester } from '#tests/lint/rule-tester.ts';
import { noModuleMockingRule } from '#tooling/lint/anti-slop/rules/no-module-mocking.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = { messageId: 'moduleMock' };

ruleTester.run('anti-slop/no-module-mocking', noModuleMockingRule, {
  invalid: [
    { code: "vi.mock('./user-store');", errors: [ERROR] },
    { code: "jest.mock('./user-store');", errors: [ERROR] },
    { code: "vi['doMock']('./user-store');", errors: [ERROR] },
    { code: "jest.unstable_mockModule('./user-store');", errors: [ERROR] },
    { code: "import { vi } from 'vitest'; vi.mock('./user-store');", errors: [ERROR] },
    { code: "import { vi as testApi } from 'vitest'; testApi.mock('./user-store');", errors: [ERROR] },
    {
      code: "import { jest } from '@jest/globals'; jest.mock('./user-store');",
      errors: [ERROR],
    },
  ],
  valid: [
    'const store = new InMemoryUserStore();',
    "vi.spyOn(store, 'save');",
    'const vi = { mock() {} }; vi.mock();',
    'function test(jest: { mock(): void }) { jest.mock(); }',
    "import { vi as localVi } from './helpers'; localVi.mock('./module');",
  ],
});
