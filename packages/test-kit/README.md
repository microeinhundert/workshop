# @microeinhundert/test-kit

Test support that knows nothing of any project, for every package's tests. Its one runtime `@microeinhundert/*` dependency is the `config` package `@microeinhundert/effect-kit` (its process runner), so any `app`, `library` or `tooling` package can use it in its tests; Turborepo's boundaries keep `config` packages from depending on it.

A helper that knows one project stays in that project's own test helpers.

A test's `console` output shows in an agent session only with `npx vp test run --silent=false`: see "Seeing a test's output" in [`docs/conventions.md`](../../docs/conventions.md).

## Running an effect under another environment variable

The kit has no helper for it: Effect reads configuration through the `ConfigProvider` service, so a test replaces the provider for the effect under test, with no process state to set or restore:

```ts
const program = Effect.provide(readSettings, ConfigProvider.layer(ConfigProvider.fromUnknown({ TMPDIR: '/private/tmp' })));
```

(`ConfigProvider.layerAdd` adds keys beside the real environment.) That is the whole helper, so a wrapper would only rename it.

Code that reads `process.env` itself, such as `os.tmpdir()` (which reads `TMPDIR`), is out of its reach. The tests do not set the variable either, since `house/no-vitest-spies` and `no-restricted-properties` refuse the ways to do it. Put the lookup behind a service the code already takes (`FileSystem`, `Path`, a `Config` read) and give the test a fake of it: a fake `FileSystem` that reports a symlinked temporary folder simulates macOS without setting `TMPDIR`.
