import { assert, describe, it } from '@effect/vitest';

import { preferStringConcat } from '#src/app/lint/prefer-string-concat.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'concat',
};

describe('studio/prefer-string-concat metadata', () => {
  it('offers no fix, since the replacement needs the `String` import', () => {
    assert.isUndefined(preferStringConcat.meta?.fixable);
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
    `const rows = sql\`\${columns}\${table}\`;`,
  ],
});
