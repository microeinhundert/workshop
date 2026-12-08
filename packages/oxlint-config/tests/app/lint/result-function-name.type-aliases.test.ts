import { resultFunctionName } from '#src/app/lint/result-function-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The import of Effect's `Result`.
 */
const RESULT = "import { Result } from 'effect';\n";

ruleTester.run('house/result-function-name', resultFunctionName, {
  invalid: [
    {
      code: `${RESULT}type DeployResult = Result.Result<Deploy, Refused>;\nconst deploy = (request: Request): DeployResult => { return decode(request); };`,
      errors: [
        {
          messageId: 'resultWithoutRequire',
        },
      ],
      name: 'a function annotated with a local alias of Result',
    },
    {
      code: `${RESULT}type Checked<A> = Result.Result<A, Refused>;\ntype DeployResult = Checked<Deploy>;\nconst deploy = (request: Request): DeployResult => { return decode(request); };`,
      errors: [
        {
          messageId: 'resultWithoutRequire',
        },
      ],
      name: 'a function annotated with an alias of a generic alias of Result',
    },
    {
      code: 'type DeployOutcome = Promise<Deploy>;\nconst requireDeploy = (request: Request): DeployOutcome => { return decode(request); };',
      errors: [
        {
          messageId: 'requireOtherType',
        },
      ],
      name: 'a require function annotated with a local alias of another type',
    },
    {
      code: "import { Option } from 'effect';\nconst requireDeploy = (request: Request): Option.Option<Deploy> => { return decode(request); };",
      errors: [
        {
          messageId: 'requireOtherType',
        },
      ],
      name: 'a require function annotated with another type of effect',
    },
    {
      code: 'namespace Models { export type DeployOutcome = Promise<Deploy>; }\nconst requireDeploy = (request: Request): Models.DeployOutcome => { return decode(request); };',
      errors: [
        {
          messageId: 'requireOtherType',
        },
      ],
      name: 'a require function annotated with a type of a namespace of the module',
    },
  ],
  valid: [
    {
      code: `${RESULT}type DeployResult = Result.Result<Deploy, Refused>;\nexport const requireDeploy = (request: Request): DeployResult => pipe(decode(request), Result.flatMap(check));`,
      name: 'a require function annotated with a local alias of Result',
    },
    {
      code: "import type { DeployResult } from './deploy-result.ts';\nexport const requireDeploy = (request: Request): DeployResult => { return decode(request); };",
      name: 'a require function annotated with a type imported from another module, which may be a Result',
    },
    {
      code: "import type { DeployResult } from './deploy-result.ts';\ntype Checked = DeployResult;\nexport const requireDeploy = (request: Request): Checked => { return decode(request); };",
      name: 'a require function annotated with a local alias of an imported type',
    },
    {
      code: "import type * as Models from './deploy-models.ts';\nexport const requireDeploy = (request: Request): Models.DeployResult => { return decode(request); };",
      name: 'a require function annotated with a type qualified by a namespace imported from another module',
    },
    {
      code: "import { Deploy } from './deploy.ts';\nexport const requireDeploy = (request: Request): Deploy.Outcome.Result => { return decode(request); };",
      name: 'a require function annotated with a type nested in an imported namespace',
    },
  ],
});
