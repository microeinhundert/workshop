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
    {
      code: `${IMPORTS}const hostLayer = TestHost.layer();\nconst appLayer = Layer.merge(studioClientLayer, hostLayer);`,
      errors: [HOST_ERROR],
      name: 'a host reached through a const',
    },
    {
      code: `${IMPORTS}import { pipe } from 'effect';\nconst appLayer = pipe(TestHost.layer(), Layer.provideMerge(studioClientLayer));`,
      errors: [HOST_ERROR],
      name: 'a host piped with the pipe function',
    },
    {
      code: `${IMPORTS}const appLayer = Layer.merge(studioClientLayer, TestHost.layer() as Layer.Layer<TestHost>);`,
      errors: [HOST_ERROR],
      name: 'a host inside a type assertion',
    },
    {
      code: `${IMPORTS}const hostLayer = TestHost.layer() satisfies Layer.Layer<TestHost>;\nconst appLayer = (hostLayer as Layer.Layer<TestHost>).pipe(Layer.provideMerge(studioClientLayer));`,
      errors: [HOST_ERROR],
      name: 'a host const inside type assertions, piped with the pipe method',
    },
  ],
  valid: [
    `${IMPORTS}const appLayer = studioClientLayer.pipe(Layer.provideMerge(TestHost.layer()));`,
    `${IMPORTS}layer(TestHost.layer(), { timeout: 10000 })('views', (it) => {});`,
    `${IMPORTS}const appLayer = Layer.provideMerge(studioClientLayer, TestHost.layer());`,
    "import { Layer } from 'effect';\nconst appLayer = Layer.merge(app, TestHost.layer());",
    `${IMPORTS}const hostLayer = TestHost.layer();\nconst appLayer = studioClientLayer.pipe(Layer.provideMerge(hostLayer));`,
    `${IMPORTS}import { pipe } from 'effect';\nconst appLayer = pipe(studioClientLayer, Layer.provideMerge(TestHost.layer() as Layer.Layer<TestHost>));`,
  ],
});
