import { noModuleMocking } from '#src/app/lint/no-module-mocking.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'moduleMock',
};

ruleTester.run('studio/no-module-mocking', noModuleMocking, {
  invalid: [
    {
      code: "import * as V from 'vitest'; V.vi.mock('./user-store');",
      errors: [ERROR],
      name: 'a namespace import',
    },
    {
      code: "vi.mock('./user-store');",
      errors: [ERROR],
    },
    {
      code: "jest.mock('./user-store');",
      errors: [ERROR],
    },
    {
      code: "vi['doMock']('./user-store');",
      errors: [ERROR],
    },
    {
      code: "jest.unstable_mockModule('./user-store');",
      errors: [ERROR],
    },
    {
      code: "jest.setMock('./user-store', { save() {} });",
      errors: [ERROR],
    },
    {
      code: "import { vi } from 'vitest'; vi.mock('./user-store');",
      errors: [ERROR],
    },
    {
      code: "import { vi as testApi } from 'vitest'; testApi.mock('./user-store');",
      errors: [ERROR],
    },
    {
      code: "import { jest } from '@jest/globals'; jest.mock('./user-store');",
      errors: [ERROR],
    },
  ],
  valid: ['const store = new InMemoryUserStore();', "vi.spyOn(store, 'save');", 'const vi = { mock() {} }; vi.mock();', 'function test(jest: { mock(): void }) { jest.mock(); }', "import { vi as localVi } from './helpers'; localVi.mock('./module');"],
});
