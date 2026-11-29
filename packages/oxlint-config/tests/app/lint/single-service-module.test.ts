import { singleServiceModule } from '#src/app/lint/single-service-module.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A module that exports one service class.
 */
const SERVICE = "export class DraftService extends Context.Service<DraftService, DraftServiceShape>()('@studio/DraftService') {}";

/**
 * A second exported service class.
 */
const OTHER_SERVICE = "export class Clock extends Context.Service<Clock, ClockShape>()('@studio/Clock') {}";

ruleTester.run('studio/single-service-module', singleServiceModule, {
  invalid: [
    {
      code: "import * as effect from 'effect'; export class DraftService extends effect.Context.Service<DraftService, DraftServiceShape>()('@studio/DraftService') {} export class Clock extends effect.Context.Service<Clock, ClockShape>()('@studio/Clock') {}",
      errors: [
        {
          messageId: 'singleService',
        },
      ],
      filename: '/repo/src/features/drafts/lib/draft-service.ts',
      name: 'a namespace import',
    },
    {
      code: `${SERVICE}\n${OTHER_SERVICE}`,
      errors: [
        {
          messageId: 'singleService',
        },
      ],
      filename: '/repo/src/features/drafts/lib/draft-service.ts',
    },
    {
      code: 'export const draftService = () => { return 1; };',
      errors: [
        {
          messageId: 'singleService',
        },
      ],
      filename: '/repo/src/features/drafts/lib/draft-service.ts',
    },
    {
      code: "class DraftService extends Context.Service<DraftService, DraftServiceShape>()('@studio/DraftService') {}",
      errors: [
        {
          messageId: 'singleService',
        },
      ],
      filename: '/repo/src/app/lib/studio-service.ts',
    },
  ],
  valid: [
    {
      code: `${SERVICE}\nclass Private { run() { return 1; } }`,
      filename: '/repo/src/features/drafts/lib/draft-service.ts',
    },
    {
      code: `${SERVICE}\n${OTHER_SERVICE}`,
      filename: '/repo/src/features/drafts/lib/draft-steps.ts',
    },
    {
      code: `${SERVICE}\n${OTHER_SERVICE}`,
      filename: '/repo/src/features/drafts/model/draft-service.ts',
    },
  ],
});
