import { ruleTester } from '#src/rule-tester.ts';
import { vitestEnvironmentFirst } from '#src/rules/vitest-environment-first.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'lateEnvironment',
};

ruleTester.run('studio/vitest-environment-first', vitestEnvironmentFirst, {
  invalid: [
    {
      code: "import { Component } from '@effect/ui';\n// @vitest-environment happy-dom\nimport { HtmlScene } from '@effect/ui/html/testing';",
      errors: [ERROR],
    },
    {
      code: "import { assert } from '@effect/vitest';\n\n/**\n * @vitest-environment happy-dom\n */\nconst ROWS = 2;",
      errors: [ERROR],
    },
  ],
  valid: [
    "// @vitest-environment happy-dom\nimport { Component } from '@effect/ui';\nimport { HtmlScene } from '@effect/ui/html/testing';",
    "/**\n * @vitest-environment happy-dom\n */\nimport { assert } from '@effect/vitest';",
    "import { assert } from '@effect/vitest';\n// a happy-dom suite\nconst ROWS = 2;",
    "import { assert } from '@effect/vitest';\n/**\n * Names the `@vitest-environment` docblock.\n */\nconst ROWS = 2;",
    '// @vitest-environment happy-dom',
  ],
});
