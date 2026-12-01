import { noPerTestLayerTimeout } from '#src/app/lint/no-per-test-layer-timeout.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each ignored timeout reports.
 */
const ERROR = {
  messageId: 'ignoredTimeout',
};

ruleTester.run('studio/no-per-test-layer-timeout', noPerTestLayerTimeout, {
  invalid: [
    {
      code: "import { layer } from '@effect/vitest'; layer(NodeServices.layer, { buildPerTest: true, timeout: BUILD_TIMEOUT })('Builds', (it) => { it.effect('builds', () => build); });",
      errors: [ERROR],
    },
    {
      code: "import { layer as block } from '@effect/vitest'; block(NodeServices.layer, { timeout: '30 seconds', buildPerTest: true })('Builds', cases);",
      errors: [ERROR],
      name: 'an aliased import, the timeout first',
    },
    {
      code: "import { it } from '@effect/vitest'; it.layer(NodeServices.layer, { buildPerTest: true, timeout: 30_000 })('Builds', cases);",
      errors: [ERROR],
      name: 'it.layer',
    },
  ],
  valid: [
    "import { it, layer } from '@effect/vitest'; layer(NodeServices.layer, { buildPerTest: true })('Builds', (it) => { it.effect('builds', () => build, BUILD_TIMEOUT); });",
    "import { layer } from '@effect/vitest'; layer(NodeServices.layer, { timeout: BUILD_TIMEOUT })('Builds', cases);",
    "import { layer } from '@effect/vitest'; layer(NodeServices.layer, { buildPerTest: false, timeout: BUILD_TIMEOUT })('Builds', cases);",
    "layer(NodeServices.layer, { buildPerTest: true, timeout: BUILD_TIMEOUT })('Builds', cases);",
  ],
});
