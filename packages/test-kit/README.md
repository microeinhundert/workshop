# @microeinhundert/test-kit

Test support that knows nothing of the Site, for every package's tests. Its one runtime `@microeinhundert/*` dependency is the `config` package `@microeinhundert/effect-kit` (its process runner), so any `app`, `library` or `tooling` package can use it in its tests; Turborepo's boundaries keep `config` packages from depending on it.

A helper that knows the Site stays in `projects/studio/apps/site/tests/helpers/`, the R2 bucket doubles among them.

A test's `console` output shows in an agent session only with `npx vp test run --silent=false`: see "Seeing a test's output" in [`docs/conventions.md`](../../docs/conventions.md).
