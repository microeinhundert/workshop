import { describe } from '@effect/vitest';

import { noVitestSpies } from '#src/app/lint/no-vitest-spies.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a spy or stub that is created or read through Vitest's `vi`.
 */
const SPY = {
  messageId: 'vitestSpy',
};

/**
 * The diagnostic of a method that only a Vitest mock has.
 */
const MOCK_METHOD = {
  messageId: 'mockMethod',
};

/**
 * The diagnostic of an import that brings in Vitest's mocking.
 */
const MOCK_IMPORT = {
  messageId: 'mockImport',
};

describe('studio/no-vitest-spies', () => {
  describe('rejects creating spies and stubs', () => {
    ruleTester.run('studio/no-vitest-spies', noVitestSpies, {
      invalid: [
        {
          code: "import { vi as mocks } from 'vitest'; const fetch = mocks.fn(answer);",
          errors: [MOCK_IMPORT, SPY],
          name: 'an aliased import',
        },
        {
          code: 'const fetch = vi.fn(answer);',
          errors: [SPY],
        },
        {
          code: "const put = vi.spyOn(bucket, 'put');",
          errors: [SPY],
        },
        {
          code: "vi.stubGlobal('fetch', worker);",
          errors: [SPY],
        },
        {
          code: "vi.stubEnv('MODE', 'test');",
          errors: [SPY],
        },
        {
          code: "const put = vi['spyOn'](bucket, 'put');",
          errors: [SPY],
        },
        {
          code: 'const mocked = vi.mocked(target.method);',
          errors: [SPY],
        },
        {
          code: 'const mocked = vi.mockObject(target);',
          errors: [SPY],
        },
        {
          code: 'const fetch = vitest.fn(answer);',
          errors: [SPY],
        },
        {
          code: 'vi.restoreAllMocks();',
          errors: [SPY],
        },
        {
          code: 'vi.clearAllMocks(); vi.resetAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs();',
          errors: 4,
        },
      ],
      valid: ['const fetch = scriptedFetch(answer);', 'answerNext(bucket.puts, answer);', 'const mocked = vitests.mocked;', 'const spy = spies.fn;', 'vi.useFakeTimers;'],
    });
  });

  describe('rejects the methods only a mock has, whatever it is called', () => {
    ruleTester.run('studio/no-vitest-spies', noVitestSpies, {
      invalid: [
        {
          code: 'spy.mockImplementation(() => 1);',
          errors: [MOCK_METHOD],
        },
        {
          code: 'spy.mockImplementationOnce(() => 1);',
          errors: [MOCK_METHOD],
        },
        {
          code: 'spy.mockReturnValue(1).mockReturnValueOnce(2);',
          errors: 2,
        },
        {
          code: 'spy.mockResolvedValue(1); spy.mockResolvedValueOnce(1);',
          errors: 2,
        },
        {
          code: 'spy.mockRejectedValue(error); spy.mockRejectedValueOnce(error);',
          errors: 2,
        },
        {
          code: 'spy.mockClear(); spy.mockReset(); spy.mockRestore();',
          errors: 3,
        },
        {
          code: "spy['mockClear']();",
          errors: [MOCK_METHOD],
        },
        {
          code: 'const calls = spy.mock.calls;',
          errors: [MOCK_METHOD],
        },
        {
          code: 'const results = spy.mock.results;',
          errors: [MOCK_METHOD],
        },
      ],
      valid: ['const calls = recordedCalls(operation);', 'const mocked = { mocked: true };', 'const result = repository.mock;', 'const mockData = loadFixture();', 'forgetCalls(operation);'],
    });
  });

  describe('rejects importing the mocking tools', () => {
    ruleTester.run('studio/no-vitest-spies', noVitestSpies, {
      invalid: [
        {
          code: "import { vi } from '@effect/vitest';",
          errors: [MOCK_IMPORT],
        },
        {
          code: "import { vi as spyLibrary } from '@effect/vitest';",
          errors: [MOCK_IMPORT],
        },
        {
          code: "import { assert, vi } from '@effect/vitest';",
          errors: [MOCK_IMPORT],
        },
        {
          code: "import type { MockInstance } from '@effect/vitest';",
          errors: [MOCK_IMPORT],
        },
        {
          code: "import { type Mock, type Mocked, type MockedFunction } from '@effect/vitest';",
          errors: 3,
        },
        {
          code: "import { vitest } from 'vitest';",
          errors: [MOCK_IMPORT],
        },
      ],
      valid: ["import { assert, describe, it, layer } from '@effect/vitest';", "import { assertSome } from '@effect/vitest/utils';", "import { vi } from './vi.ts';"],
    });
  });
});
