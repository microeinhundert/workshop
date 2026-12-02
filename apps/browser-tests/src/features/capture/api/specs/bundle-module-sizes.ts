import { BUNDLE_MODULES_PATH, ModuleSizesSchema } from '@microeinhundert/studio-vite-plugins/bundle-modules';
import type { Page } from '@playwright/test';
import { Effect, Schema } from 'effect';

import { attempt, writeCapturedPage } from '#src/features/capture/api/capture-files.ts';
import { OUTPUT } from '#src/features/capture/api/specs/capture-environment.ts';
import { CapturedModulesSchema } from '#src/features/capture/model/captured-page.ts';

/**
 * Reads the module sizes the dev server answers with.
 */
const decodeModuleSizes = Schema.decodeUnknownEffect(ModuleSizesSchema);

/**
 * The size of every module of the bundle the Site's dev server built, as it serves them on `BUNDLE_MODULES_PATH`.
 */
const bundleModuleSizes = (page: Page) => {
  return Effect.flatMap(
    attempt('read the module sizes of the bundle', async () => {
      const response = await page.request.get(BUNDLE_MODULES_PATH, {
        failOnStatusCode: true,
      });

      const body: unknown = await response.json();

      return body;
    }),
    decodeModuleSizes,
  );
};

/**
 * Records the size of every module of the bundle the page loaded, under `<state>/bundle-modules`; each load of the
 * state records them again, over the last record, since every page loads the same bundle.
 */
export const recordBundleModules = Effect.fn('recordBundleModules')(function* (page: Page, state: string) {
  const sizes = yield* bundleModuleSizes(page);

  yield* writeCapturedPage(
    OUTPUT,
    CapturedModulesSchema.make({
      name: `${state}/bundle-modules`,
      sizes,
    }),
  );
});
