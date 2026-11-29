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
      code: `const fixture = \`\${IMPORT_EFFECT}\${STATEMENT}\`;`,
      errors: [
        {
          message:
            'This template only joins strings. Use `String.concat(first, second)` from `effect`, and append further parts with `pipe(first, String.concat(second), String.concat(third))`. A RuleTester fixture composed of shared constants is joined the same way: `code: String.concat(IMPORT_EFFECT, STATEMENT)`.',
        },
      ],
      name: 'a fixture of shared constants, and the message says how to join it',
    },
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
    {
      code: `const fixture = \`\${IMPORT_EFFECT}\\nconst found = 1;\`;`,
      name: 'a fixture with text of its own around a constant',
    },
    'const fixture = String.concat(IMPORT_EFFECT, STATEMENT);',
    'const url = String.concat(origin, path);',
    `const text = \`\${count}\`;`,
    `const key = \`\${draftId}/\${requestId}\`;`,
    `const header = \`Bearer \${token}\`;`,
    `const line = \`\${name}\\n\`;`,
    'const raw = `plain`;',
    `const rows = sql\`\${columns}\${table}\`;`,
  ],
});
