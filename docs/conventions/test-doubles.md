# Services and doubles in tests

## Services

- A test provides its dependencies as layers, never by calling `Effect.run*`, and anything it acquires is released with its scope.
  - Suites sharing one stateless setup use `layer(…)` from `@effect/vitest`; a case that needs fresh state builds it inside the case.
  - An application-level test runs the application through a helper that ends it with the test's scope (`runningLauncher`), and swaps services by passing replacement layers, which the composition merges after its defaults so that they win; the composition takes no service objects or override flags.
  - A defect is injected by replacing an adapter with one whose call dies (`Effect.die`), not by breaking a platform service the defect report itself needs.
  - Test doubles of the project's ports are layers over Effect state (`Ref`, `MutableRef`, `Deferred`, `Queue`) in `tests/helpers/`; they record calls in that state, and the case reads it back.
  - A port whose answers a case scripts is a `scriptedEffect` of `@microeinhundert/test-kit`, or a `scriptedOperation` for a Promise or plain port. When the service a suite provides differs per case, the suite provides one layer over a module-scope `scriptedEffect`, rather than one test file per script.
  - Foreign APIs are doubled at the seam the code exposes: `fetch` is a `scriptedFetch` provided as `FetchHttpClient.Fetch`.

## Browser globals

- Code that reads a browser global (`navigator.clipboard`, `window.matchMedia`) takes it through a seam that a test can fill, since lint bars stubbing globals: a layer built on a thunk that reads the global each time it runs, `Clipboard.layerFrom(() => navigator.clipboard)`; a plain function takes the global as a parameter with a default. The browser is only asked when the code runs, so a server render can hold the layer.

## Promise-based callbacks

- A stand-in for a Promise-based callback API (Playwright's `test.step`) is a plain function: bookkeeping in a `MutableRef`, cleanup with `.finally`, no `async`, no `try` and no runtime of its own. A case that observes it while the body is blocked forks the call with `startImmediately: true`, reads, then succeeds a `Deferred` the body awaits and joins the fiber.
- Code under test takes what runs its Effects as a parameter, so the test passes `Effect.runPromiseWith` over its own context (`yield* Effect.context()`), keeping its services, clock and interruption.

## State between test files

- Vitest runs with `isolate: false`, so the test files of one worker share a module graph. State a test changes lives in its own scope or is reset when the test starts, and process-wide registrations happen once per module: a case that reads a counter runs under `withFreshMetrics` (`@microeinhundert/test-kit`), since `Metric.MetricRegistry` is one per process. Check a change to this area with `vp test --sequence.shuffle.files` and with `vp test --maxWorkers=1`.
