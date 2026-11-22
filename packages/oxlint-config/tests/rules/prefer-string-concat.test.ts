import { describe, it } from '@effect/vitest';
import { assertUndefined } from '@effect/vitest/utils';

import { ruleTester } from '#src/rule-tester.ts';
import { preferStringConcat } from '#src/rules/prefer-string-concat.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'concat',
};

describe('studio/prefer-string-concat metadata', () => {
  it('offers no fix, since the replacement needs the `String` import', () => {
    assertUndefined(preferStringConcat.meta?.fixable);
  });
});

ruleTester.run('studio/prefer-string-concat', preferStringConcat, {
  invalid: [
    {
      code: `const url = \`\${origin}\${path}\`;`,
      errors: [ERROR],
    },
    {
      code: `const href = \`\${url.pathname}\${url.search}\${url.hash}\`;`,
      errors: [ERROR],
    },
    {
      code: `const key = \`\${prefix(ref)}\${await name}\`;`,
      errors: [ERROR],
    },
  ],
  valid: [
    'const url = String.concat(origin, path);',
    `const text = \`\${count}\`;`,
    `const key = \`\${draftId}/\${requestId}\`;`,
    `const header = \`Bearer \${token}\`;`,
    `const line = \`\${name}\\n\`;`,
    'const raw = `plain`;',
  ],
});
