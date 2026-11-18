import { scriptRuleTester } from '#tests/lint/rule-tester.ts';
import { noServiceConstructorImportsRule } from '#tooling/lint/anti-slop/effect/rules/no-service-constructor-imports.ts';

scriptRuleTester.run('no-service-constructor-imports', noServiceConstructorImportsRule, {
  invalid: [
    {
      code: 'import { makeIssueService } from "./issue-service.ts";',
      errors: [
        {
          data: { name: 'makeIssueService' },
          messageId: 'serviceConstructorImport',
        },
      ],
      filename: 'src/runtime.ts',
      output: null,
    },
    {
      code: 'import { makeIssueService as createIssueService } from "../issue-service.ts";',
      errors: [
        {
          data: { name: 'makeIssueService' },
          messageId: 'serviceConstructorImport',
        },
      ],
      filename: 'src/runtime.ts',
      output: null,
    },
  ],
  valid: [
    {
      code: 'import { makeIssueService } from "./issue-service.ts";',
      filename: 'src/issue-service.test.ts',
    },
    {
      code: 'import { makeIssueService } from "../issue-service.ts";',
      filename: 'src/issue-service.spec.tsx',
    },
    {
      code: 'import { makeExecutionMemo } from "alchemy/Runtime/ExecutionMemo";',
      filename: 'src/runtime.ts',
    },
    {
      code: 'import { issueServiceLayer } from "./issue-service.ts";\nWorkspaceName.make("name");',
      filename: 'src/runtime.ts',
    },
    {
      code: 'import { makeissueService } from "./issue-service.ts";',
      filename: 'src/runtime.ts',
    },
  ],
});
