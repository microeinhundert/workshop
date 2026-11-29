import { noServiceConstructorImports } from '#src/app/lint/no-service-constructor-imports.ts';
import { scriptRuleTester } from '#src/shared/lib/rule-tester.ts';

scriptRuleTester.run('no-service-constructor-imports', noServiceConstructorImports, {
  invalid: [
    {
      code: 'import { makeIssueService } from "./issue-service.ts";',
      errors: [
        {
          data: {
            name: 'makeIssueService',
          },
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
          data: {
            name: 'makeIssueService',
          },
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
