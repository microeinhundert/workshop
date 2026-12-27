# Services and doubles in tests

## Services

- Services: a test provides its dependencies as layers, never by calling `Effect.run*`.
  - Suites sharing one stateless setup use `layer(…)` from `@effect/vitest`; a case that needs fresh state builds it inside the case (a helper returning a `Layer` or an Effect that constructs the fixture).
  - A Worker-level test runs the deployed application through `scopedApplication` (directly or through a fixture), which disposes it when the test's scope closes, and swaps services by passing replacement layers (the fixture's `replacements`, for example `Layer.succeed(Clock.Clock, clock)`), which the composition merges after its defaults so that they win; the composition takes no service objects or override flags.
  - Anything a test acquires is released with the test's scope.
  - A defect is injected by replacing an adapter with one whose call dies (`Effect.die`), not by breaking a platform service the defect report itself needs.
  - Test doubles of the project's ports are layers over Effect state (`Ref`, `MutableRef`, `Deferred`, `Queue`) in `tests/helpers/`; they record calls in that state, and the case reads it back.
  - The provider and preview-renderer ports are scripted operations (`@microeinhundert/test-kit`): `scriptedEffect` for a port that returns an Effect, which records a call when the effect runs, so an effect interrupted before it started leaves none, and `scriptedOperation` for a Promise or plain port, which records a call when it is made; a case scripts an answer with `answerNext` or `answerAlways` and reads the calls with `recordedCalls`.
  - When the service a suite provides differs per case, the suite provides one layer over a module-scope `scriptedEffect` and each case scripts its answer, rather than one test file per script (`house/single-top-level-suite`).
  - Foreign APIs are doubled the same way at the seam the code exposes: `fetch` is a `scriptedFetch` that a test provides as `FetchHttpClient.Fetch`, the bucket is a `scriptedBucket` whose writes and deletes are scripted operations, and a component test provides the RPC client its queries and commands call as a layer above Effect UI's `TestHost.layer()`: one over the RPC handlers in process, or one over the fixture Worker over HTTP (helpers of the project's `tests/helpers/`).

## Browser globals

- Browser globals: `house/no-vitest-spies` bars `vi.stubGlobal` and `no-mutation` bars `Object.defineProperty(navigator, …)`, so code that reads a browser global (`navigator.clipboard`, `window.matchMedia`) takes it through a seam that a test can fill: a layer built on a thunk that reads the global each time it runs, `Clipboard.layerFrom(() => navigator.clipboard)`, whose `layerBrowser` is `layerFrom` with the browser's global; a plain function takes the global as a parameter with a default instead. The test provides the layer built on its own thunk (one that finds nothing, or a scripted one), and the browser is only asked when the code runs, so a server render can hold the layer.

## Promise-based callbacks

- A stand-in for a Promise-based callback API (Playwright's `test.step`) is a plain function: it does its bookkeeping in a `MutableRef`, calls the body and settles its cleanup with `.finally`, with no `async`, no `try` and no runtime of its own. A case that observes it while the body is blocked forks the call with `startImmediately: true` (`Effect.forkChild(Effect.promise(…), { startImmediately: true })`, which runs it until it suspends before the fork returns), reads, then succeeds a `Deferred` the body awaits and joins the fiber. Code under test takes what runs its Effects as a parameter (`steppedBy(step, runner)`), so the test passes `Effect.runPromiseWith` over its own context (`yield* Effect.context()`) with the signal of the `Effect.promise` awaiting it, keeping its services, clock and interruption, and builds no runtime it never disposes.

## State between test files

- Shared modules: Vitest runs with `isolate: false`, so the test files of one worker share a module graph and run one after another. No test relies on a fresh module per file. State a test changes lives in the test's own scope or is reset when the test starts, and process-wide registrations happen once per module, not once per file: a case that reads a counter runs under `withFreshMetrics` (`@microeinhundert/test-kit`) because `Metric.MetricRegistry` defaults to one registry per process. A change to this area is checked with shuffled file order (`vp test --sequence.shuffle.files`) and with one worker (`vp test --maxWorkers=1`).
