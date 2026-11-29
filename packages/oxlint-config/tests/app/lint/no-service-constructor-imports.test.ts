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
    {
      code: 'import { makeIssueService } from "#src/features/issues/lib/issue-service.ts";',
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
      code: 'import * as Issues from "#src/features/issues/lib/issue-service.ts";\nIssues.makeIssueService();',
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
      code: 'import * as Issues from "./issue-service.ts";\nIssues["makeIssueService"]();',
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
      code: 'import * as Issues from "./issue-service.ts";\nconst { makeIssueService } = Issues;',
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
      code: 'import * as Issues from "./issue-service.ts";\nconst { makeIssueService: build } = Issues;',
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
      code: 'import * as Issues from "./issue-service.ts";\nconst { issueServiceLayer } = Issues;',
      filename: 'src/runtime.ts',
    },

    {
      code: 'import * as Issues from "#src/features/issues/lib/issue-service.ts";\nIssues.makeIssueService();',
      filename: 'src/issue-service.test.ts',
    },
    {
      code: 'import * as Issues from "#src/features/issues/lib/issue-service.ts";\nIssues.issueServiceLayer;\nIssues.service.makeIssueService();',
      filename: 'src/runtime.ts',
    },
    {
      code: 'import * as Runtime from "alchemy/Runtime";\nRuntime.makeExecutionMemo();',
      filename: 'src/runtime.ts',
    },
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
