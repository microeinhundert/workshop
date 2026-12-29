import { vitestEnvironmentFirst } from '#src/app/lint/vitest-environment-first.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'lateEnvironment',
};

/**
 * The diagnostic a docblock right above the first import reports.
 */
const ATTACHED = {
  messageId: 'attachedEnvironment',
};

ruleTester.run('house/vitest-environment-first', vitestEnvironmentFirst, {
  invalid: [
    {
      code: "// @vitest-environment happy-dom\nimport { createElement } from 'react';",
      errors: [ATTACHED],
    },
    {
      code: "/**\n * @vitest-environment happy-dom\n */\nimport { assert } from '@effect/vitest';",
      errors: [ATTACHED],
    },
    {
      code: "import { createElement } from 'react';\n// @vitest-environment happy-dom\nimport { createRoot } from 'react-dom/client';",
      errors: [ERROR],
    },
    {
      code: "import { assert } from '@effect/vitest';\n\n/**\n * @vitest-environment happy-dom\n */\nconst ROWS = 2;",
      errors: [ERROR],
    },
  ],
  valid: [
    "// @vitest-environment happy-dom\n\nimport { createElement } from 'react';\nimport { createRoot } from 'react-dom/client';",
    "/**\n * @vitest-environment happy-dom\n */\n\nimport { assert } from '@effect/vitest';",
    "import { assert } from '@effect/vitest';\n// a happy-dom suite\nconst ROWS = 2;",
    "import { assert } from '@effect/vitest';\n/**\n * Names the `@vitest-environment` docblock.\n */\nconst ROWS = 2;",
    '// @vitest-environment happy-dom',
  ],
});
