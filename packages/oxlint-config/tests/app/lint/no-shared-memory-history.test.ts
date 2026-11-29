import { noSharedMemoryHistory } from '#src/app/lint/no-shared-memory-history.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a history made when the module loads.
 */
const MODULE_SCOPE_ERROR = {
  messageId: 'moduleScope',
};

/**
 * The diagnostic of a history made when the layer value is created.
 */
const SHARED_ERROR = {
  messageId: 'sharedByBuilds',
};

/**
 * The imports of the Router and Layer modules.
 */
const IMPORTS = "import { Router } from '@effect/ui';\nimport { Effect, Layer } from 'effect';\n";

ruleTester.run('studio/no-shared-memory-history', noSharedMemoryHistory, {
  invalid: [
    {
      code: `${IMPORTS}const HISTORY = Router.memoryHistory('/library');`,
      errors: [MODULE_SCOPE_ERROR],
    },
    {
      code: `${IMPORTS}export const appLayer = appOn(Router.memoryHistory('/library'));`,
      errors: [MODULE_SCOPE_ERROR],
    },
    {
      code: `${IMPORTS}export const appAt = (url) => appOn(Router.memoryHistory(url));`,
      errors: [SHARED_ERROR],
    },
    {
      code: `${IMPORTS}export function appAt(url) {\n  return Router.memory({ history: Router.memoryHistory(url), routes });\n}`,
      errors: [SHARED_ERROR],
    },
    {
      code: "import * as Ui from '@effect/ui';\nexport const appAt = (url) => appOn(Ui.Router.memoryHistory(url));",
      errors: [SHARED_ERROR],
    },
  ],
  valid: [
    {
      code: `${IMPORTS}export const appAt = (url) => Layer.unwrap(Effect.sync(() => {\n  const history = Router.memoryHistory(url);\n  return appOn(history);\n}));`,
    },
    {
      code: `${IMPORTS}export const appAt = (url) => Layer.suspend(() => appOn(Router.memoryHistory(url)));`,
    },
    {
      code: `${IMPORTS}export const appAt = (url) => Layer.fromBuild(() => appOn(Router.memoryHistory(url)));`,
    },
    {
      code: `${IMPORTS}export const freshHistory = (url) => Router.memoryHistory(url);`,
    },
    {
      code: `${IMPORTS}it.effect('goes back', () => Effect.gen(function* () {\n  const history = Router.memoryHistory('/');\n  yield* run(history);\n}));`,
    },
    {
      code: `${IMPORTS}export const appAt = (url) => Router.memory({ routes, url });`,
    },
    {
      code: "const Router = { memoryHistory: (url) => url };\nconst HISTORY = Router.memoryHistory('/library');",
    },
  ],
});
