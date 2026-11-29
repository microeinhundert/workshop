import { noWorkerEnvironmentImport } from '#src/app/lint/no-worker-environment-import.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/no-worker-environment-import', noWorkerEnvironmentImport, {
  invalid: [
    {
      code: "import type { Environment } from '#src/app/worker-environment.ts';",
      errors: [
        {
          messageId: 'workerEnvironment',
        },
      ],
    },
    {
      code: "import { Environment } from './worker-environment';",
      errors: [
        {
          messageId: 'workerEnvironment',
        },
      ],
    },
  ],
  valid: ["import { Config } from 'effect';", "import { environmentName } from '#src/app/environment-name.ts';"],
});
