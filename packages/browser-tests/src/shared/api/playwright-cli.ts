import { Effect, Path } from 'effect';
import { Url } from 'effect/http';

/**
 * This package's root, relative to this module.
 */
const PACKAGE_ROOT = '../../..';

/**
 * The command-line entry of the Playwright this package depends on.
 */
const PLAYWRIGHT_CLI = '@playwright/test/cli';

/**
 * The absolute path of this package's root, where its Playwright configurations are and where Playwright runs, so the
 * specs it loads resolve `@playwright/test` and this package itself.
 */
export const packageRoot = Effect.gen(function* () {
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(PACKAGE_ROOT, import.meta.url));

  return yield* path.fromFileUrl(url);
});

/**
 * The absolute path of Playwright's command-line entry, which runs with `node`.
 */
export const playwrightCli = Effect.gen(function* () {
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(import.meta.resolve(PLAYWRIGHT_CLI)));

  return yield* path.fromFileUrl(url);
});
