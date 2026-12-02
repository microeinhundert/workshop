import { assert, describe, it } from '@effect/vitest';
import { ruleTester } from '@microeinhundert/oxlint-config/rule-tester';

import { hexagonalArchitectureRule } from '#src/app/lint/hexagonal-architecture-rule.ts';
import { LAYERED_ARCHITECTURE } from '#tests/helpers/layered-architecture.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'violation',
};

/**
 * The browser-to-server contract, a shared module that may read the slices' models but not their use cases.
 */
const CONTRACT = 'src/shared/rpc/contract.ts';

ruleTester.run('hexagonal-architecture', hexagonalArchitectureRule(LAYERED_ARCHITECTURE), {
  invalid: [
    {
      code: "import { saveDraft } from '#src/features/drafts/lib/save-draft.ts';",
      errors: [ERROR],
      filename: CONTRACT,
    },
    {
      code: "export { saveDraft } from '#src/features/drafts/lib/save-draft.ts';",
      errors: [ERROR],
      filename: CONTRACT,
    },
    {
      code: "export * from '#src/features/drafts/lib/save-draft.ts';",
      errors: [ERROR],
      filename: CONTRACT,
    },
    {
      code: "const loaded = import('#src/features/drafts/lib/save-draft.ts');",
      errors: [ERROR],
      filename: CONTRACT,
    },
    {
      code: "import { Contract } from '#src/shared/rpc/contract.ts';",
      errors: [ERROR],
      filename: 'src/features/drafts/model/draft.ts',
    },
    {
      code: "type Saver = import('#src/features/drafts/lib/save-draft.ts').Saver;",
      errors: [ERROR],
      filename: CONTRACT,
      name: 'an import type',
    },
    {
      code: 'const loaded = import(`#src/features/drafts/lib/save-draft.ts`);',
      errors: [ERROR],
      filename: CONTRACT,
      name: 'a dynamic import of a template literal',
    },
    {
      code: "import { saveDraft } from '#src/features/drafts/lib/save-draft.ts';",
      errors: [ERROR],
      filename: '/repo/apps/site/src/shared/rpc/contract.ts',
      name: 'a file below a nested package root, outside the directory the linter runs in',
    },
  ],
  valid: [
    {
      code: "import { DraftViewSchema } from '#src/features/drafts/model/draft-view.ts';",
      filename: CONTRACT,
    },
    {
      code: "import { Identifier } from '@microeinhundert/kernel/model/identifier.ts';",
      filename: CONTRACT,
    },
    {
      code: "import { Contract } from '#src/shared/rpc/contract.ts';",
      filename: 'src/features/drafts/ui/draft-form.ts',
    },
    {
      code: 'const DraftViewSchema = 1; export { DraftViewSchema };',
      filename: CONTRACT,
    },
    {
      code: 'const loaded = import(specifier);',
      filename: CONTRACT,
    },
    {
      code: `const loaded = import(\`#src/features/\${slice}/lib/save-draft.ts\`);`,
      filename: CONTRACT,
    },
    {
      code: "type View = import('#src/features/drafts/model/draft-view.ts').DraftView;",
      filename: CONTRACT,
    },
  ],
});

describe('hexagonal-architecture', () => {
  it('describes itself as a problem', () => {
    const { meta } = hexagonalArchitectureRule(LAYERED_ARCHITECTURE);

    assert.strictEqual(meta?.type, 'problem');
    assert.isString(meta?.docs?.description);
  });
});
