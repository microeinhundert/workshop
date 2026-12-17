import { join } from 'node:path';

import { noServiceConstructorImports } from '#src/app/lint/no-service-constructor-imports.ts';
import { scriptRuleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The root of the fixture package under `tests/fixtures/`, whose modules export a service constructor
 * (`issue-service.ts`, and behind a `pipe` or a constructor imported by name in `piped-services.ts`), a pure factory
 * (`lexer.ts`) and builders from a run-time value (`project-resolver.ts`, `project-reader.ts`), all in
 * `src/shared/lib/`, and whose `package.json` maps `#src/*` to `./src/*` and `#issues` to
 * the service constructor's module.
 */
const FIXTURE_ROOT = join(import.meta.dirname, '..', '..', 'fixtures', 'service-package');

/**
 * The path of a module of the fixture package.
 */
const inFixture = (path: string): string => {
  return join(FIXTURE_ROOT, path);
};

/**
 * A module of the fixture package that reads `makeIssueService`, reported once.
 */
const importsIssueService = (code: string, path: string) => {
  return {
    code,
    errors: [
      {
        data: {
          name: 'makeIssueService',
        },
        messageId: 'serviceConstructorImport',
      },
    ],
    filename: inFixture(path),
    output: null,
  };
};

/**
 * A module of the fixture package that imports the named service constructor of `piped-services.ts`, reported once.
 */
const importsPipedService = (name: string) => {
  return {
    code: `import { ${name} } from "./piped-services.ts";`,
    errors: [
      {
        data: {
          name,
        },
        messageId: 'serviceConstructorImport',
      },
    ],
    filename: inFixture('src/shared/lib/runtime.ts'),
    output: null,
  };
};

scriptRuleTester.run('house/no-service-constructor-imports', noServiceConstructorImports, {
  invalid: [
    importsPipedService('makeTracedService'),
    importsPipedService('makeAnnotatedService'),
    importsPipedService('makeNamedService'),
    importsIssueService('import { makeIssueService } from "./issue-service.ts";', 'src/shared/lib/runtime.ts'),
    importsIssueService('import { makeIssueService as createIssueService } from "../issue-service.ts";', 'src/shared/lib/app/runtime.ts'),
    importsIssueService('import { makeIssueService } from "#src/shared/lib/issue-service.ts";', 'src/shared/lib/app/runtime.ts'),
    importsIssueService('import { makeIssueService } from "#issues";', 'src/shared/lib/runtime.ts'),
    importsIssueService('import * as Issues from "#src/shared/lib/issue-service.ts";\nIssues.makeIssueService;', 'src/shared/lib/runtime.ts'),
    {
      code: 'import { makeIssueService } from "#src/shared/lib/issue-service.ts";',
      errors: [
        {
          message:
            'Do not import Effect service constructor "makeIssueService" into runtime code. Import the owning Layer, yield the contextual service, and allow its requirements to propagate to the composition root. A service built from a value known only at run time (configuration the program loads), which no Layer at the composition root can build, takes that value as a parameter: make its constructor a function of it and provide what it returns with `Effect.provideService` where the value is loaded.',
        },
      ],
      filename: inFixture('src/shared/lib/runtime.ts'),
      output: null,
    },
  ],
  valid: [
    {
      code: 'import { makeLabels } from "./piped-services.ts";',
      filename: inFixture('src/shared/lib/runtime.ts'),
    },
    {
      code: 'import { makeLexer } from "./lexer.ts";\nmakeLexer("echo");',
      filename: inFixture('src/shared/lib/runtime.ts'),
    },
    {
      code: 'import * as Lexers from "#src/shared/lib/lexer.ts";\nLexers.makeLexer("echo");\nconst { makeLexer } = Lexers;',
      filename: inFixture('src/shared/lib/runtime.ts'),
    },
    {
      code: 'import { makeProjectResolver } from "./project-resolver.ts";',
      filename: inFixture('src/shared/lib/runtime.ts'),
    },
    {
      code: 'import { makeProjectReader } from "./project-reader.ts";',
      filename: inFixture('src/shared/lib/runtime.ts'),
    },
    {
      code: 'import { makeIssueTracker } from "./issue-tracker.ts";',
      filename: inFixture('src/shared/lib/runtime.ts'),
    },
    {
      code: 'import * as Issues from "./issue-service.ts";\nconst { issueServiceLayer } = Issues;',
      filename: inFixture('src/shared/lib/runtime.ts'),
    },
    {
      code: 'import * as Issues from "#src/shared/lib/issue-service.ts";\nIssues.makeIssueService;',
      filename: inFixture('src/shared/lib/issue-service.test.ts'),
    },
    {
      code: 'import * as Issues from "#src/shared/lib/issue-service.ts";\nIssues.issueServiceLayer;\nIssues.service.makeIssueService;',
      filename: inFixture('src/shared/lib/runtime.ts'),
    },
    {
      code: 'import * as Runtime from "alchemy/Runtime";\nRuntime.makeExecutionMemo();',
      filename: inFixture('src/shared/lib/runtime.ts'),
    },
    {
      code: 'import { makeIssueService } from "./issue-service.ts";',
      filename: inFixture('src/shared/lib/issue-service.test.ts'),
    },
    {
      code: 'import { makeIssueService } from "../issue-service.ts";',
      filename: inFixture('src/shared/lib/app/issue-service.spec.tsx'),
    },
    {
      code: 'import { makeExecutionMemo } from "alchemy/Runtime/ExecutionMemo";',
      filename: inFixture('src/shared/lib/runtime.ts'),
    },
    {
      code: 'import { issueServiceLayer } from "./issue-service.ts";\nWorkspaceName.make("name");',
      filename: inFixture('src/shared/lib/runtime.ts'),
    },
  ],
});
