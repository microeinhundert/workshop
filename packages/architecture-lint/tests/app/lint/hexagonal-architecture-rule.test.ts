import { ruleTester } from '@studio/oxlint-config/rule-tester';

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
  ],
  valid: [
    {
      code: "import { DraftViewSchema } from '#src/features/drafts/model/draft-view.ts';",
      filename: CONTRACT,
    },
    {
      code: "import { Identifier } from '@studio/kernel/model/identifier.ts';",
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
  ],
});
