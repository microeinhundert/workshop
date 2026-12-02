# @microeinhundert/test-kit

Test support that knows nothing of any project, for every package's tests. Its one runtime `@microeinhundert/*` dependency is the `config` package `@microeinhundert/effect-kit` (its process runner), so any `app`, `library` or `tooling` package can use it in its tests; Turborepo's boundaries keep `config` packages from depending on it.

A helper that knows one project stays in that project's own test helpers.

A test's `console` output shows in an agent session only with `npx vp test run --silent=false`: see "Seeing a test's output" in [`docs/conventions.md`](../../docs/conventions.md).
