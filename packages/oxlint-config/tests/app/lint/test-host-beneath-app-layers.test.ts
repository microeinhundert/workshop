import { testHostBeneathAppLayers } from '#src/app/lint/test-host-beneath-app-layers.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The imports of the host and of `Layer`.
 */
const IMPORTS = "import { TestHost } from '@effect/ui/testing';\nimport { Layer } from 'effect';\n";

/**
 * The diagnostic of a host that is not beneath the app's layers.
 */
const HOST_ERROR = {
  messageId: 'hostNotBeneath',
};

ruleTester.run('studio/test-host-beneath-app-layers', testHostBeneathAppLayers, {
  invalid: [
    {
      code: `${IMPORTS}const appLayer = Layer.merge(studioClientLayer, TestHost.layer());`,
      errors: [HOST_ERROR],
    },
    {
      code: `${IMPORTS}const appLayer = Layer.mergeAll(ListGroups.layer, TestHost.layer(), ListImages.layer);`,
      errors: [HOST_ERROR],
    },
    {
      code: `${IMPORTS}const appLayer = studioClientLayer.pipe(Layer.provide(TestHost.layer()));`,
      errors: [HOST_ERROR],
    },
    {
      code: `${IMPORTS}const appLayer = TestHost.layer().pipe(Layer.provideMerge(studioClientLayer));`,
      errors: [HOST_ERROR],
    },
    {
      code: "import * as Testing from '@effect/ui/testing';\nimport * as Effect from 'effect';\nconst appLayer = Effect.Layer.merge(app, Testing.TestHost.layer());",
      errors: [HOST_ERROR],
    },
  ],
  valid: [
    `${IMPORTS}const appLayer = studioClientLayer.pipe(Layer.provideMerge(TestHost.layer()));`,
    `${IMPORTS}layer(TestHost.layer(), { timeout: 10000 })('views', (it) => {});`,
    `${IMPORTS}const appLayer = Layer.provideMerge(studioClientLayer, TestHost.layer());`,
    "import { Layer } from 'effect';\nconst appLayer = Layer.merge(app, TestHost.layer());",
  ],
});
