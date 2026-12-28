---
name: effect
description: Playbook for writing, reviewing or refactoring code of any workspace that uses Effect 4.2.2 (effect, effect/http, effect/rpc, effect/reactivity, effect/ai, effect/crypto, effect/encoding, effect/sql, @effect/vitest), with rules of their own for an application on Cloudflare Workers or with D1.
---

# Effect 4 playbook

Installed version: `effect@4.2.2` (with `effect/sql`), `@effect/vitest@4.2.2` and `@effect/platform-node@4.2.2` (Node.js programs, tooling and tests). A rule that opens with a platform ("On Workers, …", "With D1, …") holds for an application on that platform alone; every other rule holds on any. The playbook covers every workspace that uses Effect; `node_modules/` is the repository root's, and a project's own skill (in `projects/<project>/.agents/skills/`) adds the exemplars and the rules of that project. Every API name in this skill is an export of `node_modules/effect` 4.2.2; anything not checked is marked _(unverified)_. A note "verified in <version>" names the version its behaviour was probed on.

Authority order when sources disagree:

1. `node_modules/effect/dist/*.d.ts` (exact signatures, JSDoc "Gotchas")
2. `node_modules/effect/AGENTS.md` and `node_modules/effect/ai-docs/src/**`
3. `effect.website/docs/v4/*` and `github.com/Effect-TS/effect/migration/*.md`
4. Anything written for Effect 3 (blog posts, older answers, training data): treat as wrong until verified.

Confirm that an export is declared in `node_modules/effect/dist/*.d.ts` before using it: `src/` and `dist/*.js` hold exports the declarations lack. `Schema.UnknownFromJsonString` is in `src/Schema.ts` and `dist/Schema.js` but not `dist/Schema.d.ts`, so a call fails with TS2551 or, through inference, leaves an `any` far from it; write `Schema.fromJsonString(Schema.Unknown)`.

Project rules that shape every snippet below: arrow functions with block bodies (generators passed to `Effect.gen`/`Effect.fn` excepted), ≤ 10 statements and ≤ 30 lines per function, no returned ternaries, JSDoc on every function and module constant, hexagonal layering ([Modules](../../../docs/conventions/modules.md#where-a-module-sits)). Snippets omit JSDoc for brevity; real code must have it.

## Mental model

- `Effect<A, E, R>` is a lazy description: success `A`, typed failure `E`, required services `R`. Nothing runs until a runtime executes it.
- Two failure kinds: expected failures (values in `E`, tagged classes) and defects (bugs, `Effect.die`, thrown exceptions). Only the first is part of the domain.
- Services are typed keys (`Context.Service`) whose implementations are built by `Layer`s; `R` lists what is still missing. Provide layers once at the composition root.
- `Schema` is a bidirectional codec: one declaration yields the TS type, the decoder for untrusted input and the encoder for output.
- Pure fallible logic uses `Result` (v4's `Either`); effects lift it with `Effect.fromResult` (a project may lift it with a helper of its own).
- Resources live in a `Scope`; layers and `Effect.acquireRelease` close them in reverse order.

## How the repository uses Effect

- **Services**: classes extending `Context.Service`, where the id is the package name, the module path and the class name (`'@microeinhundert/<package>/features/<slice>/lib/<module>/<Class>'`; effect-tsgo's `deterministic-keys` drops the class name only when the file's name without its extension equals it ignoring case, as `viewer.ts` for `Viewer` gives `'@microeinhundert/<package>/app/views/viewer'`, and keeps it for a kebab-case file of a longer name, as `git-reads.ts` for `GitReads` gives `'@microeinhundert/<package>/features/git/api/git-reads/GitReads'` (`strings.EqualFold(onlyFileName, className)` in its key builder, `internal/keybuilder` of Effect-TS/tsgo)).
  - One definition pattern, enforced by `house/consistent-service-definition`: a service its module implements passes its `make` and infers its shape from it (`Context.Service<Self>()(id, { make })`, which also exposes `Self.make`); a port, a request value or a pure service names its shape with an interface (`Context.Service<Self, Port>()(id)`).
  - A static layer is `layerNoDeps` while it still requires other services and `layer` once it requires none (`static readonly layerNoDeps = Layer.effect(this, this.make)`).
  - The operations of a service are `(typeof Self)['Service']`, never `ReturnType`/`Effect.Success` of its `make`.
  - Ports live in `*/model/`, one per file named after it (`order-repository.ts`, `clipboard-port.ts` for the `ClipboardPort` interface of a `Clipboard` service), adapters in `*/api/`, use cases in `features/*/lib/`; a UI package keeps a browser service and its adapter together in its `shared/ui/<name>/` component folder.
  - A static layer named for its adapter (`layerBrowser`) sits beside `layer`, and a layer factory taking the adapter's dependency as a thunk (`layerFrom(read)`) is the seam its tests script.
  - A service value written as an object literal is wrapped in `Self.of({ … })`.
- **Composition root**: an application provides its layers once, at its composition root: the use-case layers stack with `Layer.provideMerge` / `Layer.provide`, the adapters are provided privately with `Layer.provide` (each adapter class carries its own static layer), together with the domain event buses, and only what callers must reach (platform services, credential crypto) is exposed with `Layer.provideMerge`.
  - A long-lived runtime (a server's process) builds the application layer once and gives each request only a `Context` with what is per request, such as the user's repositories. On Workers the runtime is the isolate's, and the request's `Context` also holds its configuration and what is built over its bindings.
  - Tests replace platform services or adapters by passing a layer to the application's factory, which is merged after the defaults at every level: `Context.mergeAll` lets the later service of a key win, and the memo map builds the shared layer once.
  - `Layer` is contravariant in its output, so a `Layer.Layer<never>` parameter accepts any requirement-free layer.
  - Below the composition root (in a function, a test or a test helper), code that needs a layer's services pipes its effect through `provideBuilt(layer)` of `@microeinhundert/effect-kit` (it builds the layer with `Layer.buildWithScope` in a scope of its own that lasts as long as the effect (`Effect.scopedWith`) and provides what it built with `Effect.provideContext`; a `Scope` the effect requires stays in its requirements, the caller's, not the layer's; write that pair by hand only where the built context is also read, as `Layer.build(layer)` with `Context.get` does), or reads one port with `Context.get` (`Effect.map(Layer.build(trackerLayer([])), Context.get(Tracker))`; a helper that runs a hook is scoped by `Effect.fn`'s `Effect.scoped` step),
    - since `effecttsgo/strict-effect-provide` refuses `x.pipe(Effect.provide(layer))` outside an entry point (it sees only the piped call),
    - `house/no-bare-layer-provide` refuses the rest: a bare `Effect.provide(layer)` that a helper returns or a constant holds, and `Effect.provide(effect, layer)`, whenever the layer is one by its syntax (a name that is or ends in `layer`/`Layer`, `layerNoDeps` or `layerTest`, or a `Layer.*` value or call) and the call is not handed to a run,
    - and `house/no-service-constructor-imports` refuses importing a service's `make…` constructor into runtime code.
- **Errors**: tagged error classes; every error class lives in a failures module named `<concern>-failures.ts`, never `*-errors.ts` (`house/failure-module-name`; their shared `FAILURE_FIELDS`, whose server-only `cause` is `ServerOnlyCause` of `packages/effect-kit/src/shared/lib/server-only-cause.ts`, the one codec the packages that cross a wire share).
  - They are `Schema.TaggedError` classes (schema-backed, serialisable over RPC), unions of them are `Schema.Union`s.
  - `FAILURE_FIELDS.cause` is server-only: it never encodes, because `Schema.Defect()` would send the name and message of a wrapped foreign error to the client (`excludeCause` only drops the nested `Error.cause`).
  - Wrapper errors carry a typed `reason` union; reasons are read for diagnostics, and `Effect.catchReason(s)` is the handler to use when one needs recovery.
  - Every `Effect.catch*` handler is a function of the failure, `Function.constant(Effect.succeedNone)` where the answer is a fixed effect.
  - The type check catches an effect passed in its place (TS2345, in every form checked: data-last, data-first, the fallback for the other reasons, an `Effect.fn` step); where a cast or an `any` hides that error, the program dies with "f is not a function" when the handler runs.
  - A failure class's static `make` is not bound to its class: passed as a value (`Option.match(option, { onNone: LicenceUnknown.make })`) it type-checks and throws "self is not a constructor" at run time, so pass `() => LicenceUnknown.make({ … })` (`house/no-unbound-failure-make`).
- **Pure domain logic**: a function annotated `Result.Result<…>` (or a type alias of the module for one), or returning a `Result` (a call of an `effect` `Result` function such as `Result.gen`, `Result.fail` or `Result.map(result, f)`, in its data-first form when the function is dual; a `Result` value such as `Result.void`; or a call of a `require*` function) is named `require*`.
  - `house/result-function-name` reports a `require*` name only on a function built with `Effect.fn`, `Effect.fnUntraced` or `Effect.fnUntracedEager`, or annotated with a type other than `Result`, and on a `require*` constant bound to an `Effect.gen` effect or its `.pipe(…)`/`pipe(…)`: a plain unannotated `require*` function is not checked, nor one annotated with a type imported from another module or qualified by a namespace imported from one (`Models.DeployResult`; either may be an alias of `Result`), and an object member is exempt from the missing-`require*` report.
  - Declarations, `const` functions, class methods and class fields are checked.
  - They combine with `Result.gen` and are lifted into effects with `Effect.fromResult` or a project's helper over it.
- **Foreign promises**: A project's `io(() => …)` helper wraps `Effect.tryPromise` and classifies rejections as its own failures; an operation that can observe cancellation takes the `AbortSignal` `tryPromise` passes it. `house/no-effect-promise` bans `Effect.promise` in source; a Promise whose rejection is a defect (a dynamic import of a bundled chunk) is wrapped with `Effect.tryPromise({ catch: Cause.die, try })` followed by `Effect.catch(Effect.failCause)`. Tests may wrap one that can reject with `Effect.promise`, since its defect fails the test (`house/no-effect-promise` is off for `tests/**`), but a rejection the test expects still goes through `tryPromise` into a typed failure, so a crash cannot pass for it.
- **HTTP**: `effect/http` (`HttpClientRequest.schemaBodyJson` and `HttpIncomingMessage.schemaBodyJson` in an adapter, `HttpServerResponse.*`).
  - One `HttpRouter.toWebHandler` serves every route of an application (pages, forms, files, assets, RPC, MCP and operator routes), sharing the application layer's memo map with the application's `ManagedRuntime`.
  - A client abort interrupts the request's fiber (`HttpEffect.toWebHandlerWith`), while a write finishes despite it, in an uninterruptible region ([Client abort](references/community-patterns.md#45-client-abort--interruption-streaming-keeps-the-scope)). Which handlers it interrupts: [Serving requests](references/official-platform.md#serving-requests-all-modules).
  - On Workers, `request.signal` fires for a client abort under the `enable_request_signal` compatibility flag, and `waitUntil` keeps the request alive until its scope closes, so that the write can finish.
  - One function wraps a route's program at the effect boundary: typed failures become error responses, defects the reported 500, with the method and route on its logs.
  - A posted form is read with `Multipart` through `request.multipartStream`.
  - Outbound adapters reach third parties through one shared outbound client: a transport (no redirects followed, no trace headers, credential headers redacted) wrapped in `HttpClient.withScope`, whose result is an `HttpClient.With<HttpClientError, Scope>`, not an `HttpClient`, so a helper that takes the scoped client names that type; an adapter that scopes its own responses takes the transport and applies `HttpClient.withScope` and `Effect.scoped` itself.
  - A client response is branched on with `HttpClientResponse.matchStatus`, exact statuses such as `401` as their own cases, never an `if` or a conditional on a comparison of `response.status` or a predicate called on it (`house/prefer-match-status`); a client that fails a response with its adapter's own error filters it with `HttpClient.filterOrFail`, whose predicate may read `response.status`.
  - A test of a deadline scripts a `fetch` that never answers with `neverAnswering` of `@microeinhundert/test-kit`.
  - A foreign Promise or stream callback inside a request runs on the calling fiber's services (`Effect.runPromiseWith(services)`; `Stream.toReadableStreamWith(stream, services)` for a stream), never through a bare `Effect.runPromise`.
  - A failure that keeps an `HttpClientError` as its cause keeps the request with it, body and headers (an API key, a client secret, a bearer token): build every such failure through one function that reduces the cause to its reason's tag and message, whether the request could not be sent or its answer could not be read.
- **Crypto/encoding**: `Aead`, `SecureRandom`, `Digest` (`effect/crypto`; the operator endpoints compare SHA-256 digests of migration tokens with `Mac.timingSafeEqual`, since it returns early on unequal lengths; request IDs can derive from a SHA-256 digest), `Hex` (`effect/encoding`), `Schema.Uint8ArrayFromBase64` for base64 bytes.
- **Configuration**: `Config`, resolved against the program's `ConfigProvider` (the process's environment by default; on Workers, a per-request `ConfigProvider.fromUnknown(env)` in the request context); secrets as `Schema.Redacted`, and `Config.Redacted` for a variable named for a key, secret, token, password, DSN or proxy (`house/redacted-secret-config`).
- **Observability**: JSON `Logger` layer, `Effect.annotateLogs` on routes and pages, `ErrorReporter` for defects, `Metric` counters/timers for the calls an application measures, each finished call also logged with its outcome and `durationMs`.
  - A log's message is a snake_case event-name literal, or a module constant of one, with no further arguments (`house/log-event-name`), and no annotation key names content such as a message, URL, payload or secret (`house/no-sensitive-log-annotations`).
  - No `log` option on `Effect.ignore` or `Effect.ignoreCause`, which would log the whole cause.
    - A package may keep helpers that log the event with the failure's tag, then drop it: `ignoreLogged`.
    - `ignoreCauseLogged` replaces the `Effect.ignoreCause` option (and `optionalCauseLogged` the `Effect.option` one, answering none for any cause), logging whether the cause held a typed failure's tag, a defect or only an interrupt, and reporting a cause with a defect to `ErrorReporter`; the running fiber's own interruption is neither logged nor dropped.
    - Without such a helper, `Effect.tapError` with an annotated `Effect.log*` event then `Effect.ignore`, or then `Effect.orElseSucceed(() => value)` where a fallback value stands in for the result, or then `Effect.option` where a failure means none.
    - A failure that is itself the answer stays dropped bare, with no log: a lookup that finds nothing, a file that is absent or not the expected kind, cleanup after the work's own outcome is settled, the log writer's own write.
    - No rule can tell such a drop from a lost failure, since it depends on what the caller does with the answer, so the log goes where a lost failure would change a decision, such as a failed git read that turns into no answer.
  - Loggers and the log level are set for the whole program at the composition root (`Logger.layer` in the entry point's layer); for one effect, the forms the house rules accept are: `Effect.provideService(References.MinimumLogLevel, 'Debug')` for the minimum level (Effect's own example under `MinimumLogLevel` in `node_modules/effect/src/References.ts`), `Effect.withLogger(effect, logger)` to add a logger beside the current ones, and, to replace the set, `provideBuilt(Logger.layer([…]))` (the form for a layer below the composition root, above).
  - `Effect.provide(Logger.layer(…))` inside a function is refused by `effecttsgo/strict-effect-provide` (piped) and `house/no-bare-layer-provide` (bare), and `Effect.provideService(References.CurrentLoggers, new Set(…))` by `no-restricted-globals`, since the reference holds a native `ReadonlySet`.
  - A logger that leaves some lines to another, such as the debug lines only a debug log takes, filters them itself in its `Logger.make`, since the minimum level applies to every logger of the effect.
- **Domain events**: one `EventBus` port per slice (each with its own `Schema.TaggedUnion` in the slice's `model/`, the contract shared in one module) on an unbounded `PubSub`; subscribers take a scoped `PubSub.subscribe` (a test reads its subscription with `PubSub.takeUpTo(subscription, n)`, `n` well above the most events the flow can publish, so a duplicate shows; `PubSub.takeAll` returns a non-empty array and suspends on an empty subscription, so a test that asserts nothing was published would hang on it, and a streaming subscriber would use `Stream.fromSubscription`). An application's buses log each event when it is published, in the publishing request; no subscriber fiber runs with the runtime.
- **Tests**: `@effect/vitest` (`it.effect`, `layer`; a plain `it`/`test` whose callback returns an Effect passes without running it, since Vitest awaits only a thenable, which `house/no-effect-in-plain-test` reports) and its `assert` (`import { assert, it } from '@effect/vitest'`, as most tests do), with `@effect/vitest/utils` only for its helpers that `assert` lacks (`assertSome`, `assertNone`, `assertSuccess`, `assertFailure`, ...), `TestClock` from `effect/testing`.
  - Every `it.effect` runs on the test clock, which starts at 0 and never moves by itself, so an `Effect.sleep`, a `Schedule` or an `Effect.timeout` the test does not drive hangs silently until Vitest's own timeout, and no message points at the clock: fork the effect, `TestClock.adjust` past the wait, then `Fiber.join`.
  - A property test (`it.prop`) that fails with `Property exhausted after N run(s) and M discard(s)` has an arbitrary that rejects nearly every sample (a sparse `Schema.isPattern` or rare predicate, `Arbitrary.filter`), and the message does not name the filter: build the valid values directly (`references/official-schema.md`, Property tests).
  - Inside a `layer(…)` block there is no `it.live` (the block's `it` is `Vitest.MethodsNonLive`, `node_modules/@effect/vitest/src/index.ts`), and its `it.effect` runs on the test clock, where a wait on a timer or a deadline never advances and the test only times out; a child process itself runs on real time, but a wait for it that polls or retries on a schedule (`Schedule.spaced`, `Effect.retry`) or sleeps is a timer wait and stalls the same way.
  - A suite whose tests need the real clock passes `excludeTestServices: true` to the top-level `layer(…)` (a nested `it.layer` does not take the option), as `packages/effect-kit/tests/shared/lib/run-process.test.ts` does.
    - One call that needs it in a test-clock test runs under `TestClock.withLive(effect)`.
      - `house/no-live-clock-in-effect-tests` reports it unless a `// Live clock: <why>` comment stands on the line above its statement (a test that waits on a real child process is the case it allows).
      - The rule reports a delay a constant of the module holds (`const settle = TestClock.withLive(Effect.sleep(…))`) once, where it is made; a gate the awaited work opens takes its place.
      - An exchange with a real server or process goes through `inRealTime('<what>')` of `@microeinhundert/test-kit` instead, which also bounds it and names it where it hangs, after four seconds or the limit given as its second argument. It serves a suite without a test clock (`it.live`, `excludeTestServices: true`) as well.
      - A fiber whose join or interruption it bounds is forked with the kit's `forkUnawaited` where it may not end when interrupted: a test awaits its own `Effect.forkChild` children as it ends, so such a child keeps it running and Vitest's bare timeout hides the defect.
  - A test that asserts a fiber was interrupted awaits it: in Effect 4 `Fiber.interrupt(fiber)` returns `Effect<void>` and no exit, so the test runs `yield* Fiber.interrupt(fiber)`, then `const exit = yield* Fiber.await(fiber)` and `assert.isTrue(Exit.hasInterrupts(exit))` (`packages/test-kit/tests/shared/lib/stand-in-spawners.test.ts`).
  - An empty array literal given where a generic function takes a list of a service-carrying type (`dispatch(policies: readonly Policy<Requirements>[], …)`) infers the requirements as `unknown` unless the call's expected type fixes them, as inside `Effect.gen`; the type check then reports only a missing service `unknown` (TS2379, effect-tsgo's TS377004 `missingEffectContext`) at the run, nowhere near the literal.
    - Pass a typed empty constant (`const NO_POLICIES: readonly Policy[] = []`) or the type argument (`dispatch<never>([], input)`).
  - A `layer(…)` block builds its test console and test clock once for all its cases unless it passes `buildPerTest: true`, so the lines of earlier cases stay in `TestConsole.logLines`: a block whose cases read the console passes it on the outermost `layer(…)` (a nested `it.layer(…, { buildPerTest: true })` in a shared block still reads the outer block's console), with the comment `// A test console per case, so each reads only what its own run printed.`).
    - Never read the last line instead (`house/no-shared-console-reads` reports a read in a block without it).
    - A case that runs several commands reads each run's lines with `printedBy` of `@microeinhundert/test-kit`.
  - A deadline test whose code does real file-system or process work before its timer starts forks the code with `forkUntilSleeping(effect, deadline)` of `@microeinhundert/test-kit`, which gives the fiber once a fiber of the effect waits on a sleep that was exactly as long as the deadline when it was opened, and waits past every other one (it runs the effect under a `Supervisor` that records the latch each of its fibers waits on and reads the clock's pending sleeps with `TestClock.stateUnsafe()`, so a sleep of other work on the clock does not count), then runs `TestClock.adjust(deadline)` and `Fiber.join`.
    - An `adjust` before the timer moves past nothing, and `layer(…)` offers no `it.live`, so neither a real deadline under `TestClock.withLive` nor an advance repeated on the real clock stands in for it.
    - It looks after every few scheduler turns, for four seconds of real time at most, and then fails the test, naming the sleep it waited for and those it saw. It cannot tell two sleeps of one length apart: where the code opens two in turn with real I/O under the first, a stand-in that signals when the second one's work starts stays the way to wait.
    - A pending deadline does not tell how far its work is: it is there as soon as the work first waits, which may be for a file it reads, so the clock may pass it before the step the test means, and a test that something is stopped passes though it never ran. Such a test also waits for a stand-in's signal that the step runs (`startSignal` of the same kit) before it moves the clock, and is proven by a run in which the step never starts, which has to fail.
    - A fiber that sleeps again, such as one that polls, is waited for again before the next advance: `TestClock.adjust(interval)`, `yield* untilSleeping(fiber, interval)`, `TestClock.adjust(interval)`. The work it does once woken takes real time, and an `adjust` before its next timer exists moves past nothing and hangs the test. Only a timer opened since the last wait and after the clock woke the fiber counts, so a deadline around the poll cannot stand in for the poll's own ([Moving the test clock past more than one sleep](../../../packages/test-kit/README.md#moving-the-test-clock-past-more-than-one-sleep)).
    - It is also the start gate of an interruption test: `forkUntilSleeping(effect, pause)` gives the fiber once the code waits on a stand-in's sleep on the test clock (`pausingSpawner`'s pause), then the test interrupts the fiber and asserts what the interruption left. This is sound where the code's first sleep as long as `pause` comes after the work the test means to interrupt has started.
      - `Fiber.interrupt` completes only once the fiber has ended, so a pause that may sit in an uninterruptible region (an acquire) is advanced while the interrupt waits: fork the interrupt, `TestClock.adjust(pause)`, then `Fiber.join` it (a project's skill names its exemplar).
      - A process that hangs on `Effect.never` (`hangingSpawner`) is no sleep: the helper sees it only where the code has a clock sleep of its own, such as a deadline, and otherwise fails the test, naming the sleep it waited for.
    - Pass the length the code gives the timer, not what is left of it. The `Supervisor` module the helper builds on is `@stability experimental`, so an Effect update may change it.
  - A Vitest global setup is one scoped `Effect.gen` that acquires what the run needs together with its release (`makeTempDirectoryScoped`, `Effect.acquireRelease`), run by `runGlobalSetup(setup, layer)` of `@microeinhundert/test-kit`: the teardown Vitest awaits closes the scope, and a failed setup releases at once.
  - A test helper runs git only through `git` of `@microeinhundert/git/testing`, and no package but `@microeinhundert/git` starts git or `gh` itself (`house/no-raw-git-command`).
    - That `git` gives each run an empty temporary global configuration (never `/dev/null`, which a `git config --global` replaces with a regular file for the whole machine), no system configuration, a fixed author and `main` as the first branch, so the machine's settings (commit signing, push negotiation) neither slow a test nor change what it sees.
  - An application that a fixture builds and starts (a server, a Worker) runs on the real clock while `it.effect` runs the test on `TestClock`, which starts in 1970: pair such a fixture with `it.live` when the test compares dates the application reads, or pass a `Clock` in the fixture's replacements.
  - Code that compares a real file's mtime with `Clock.currentTimeMillis` sees every file as from the future on `TestClock`, which starts at 0: set the clock first with `TestClock.setTime(Duration.days(20_000).pipe(Duration.toMillis))` (`Date` and `DateTime.makeUnsafe` are refused by lint) and give the files their times with `fileSystem.utimes` relative to `yield* DateTime.now`, or set the clock to the files' real time when the code under test wrote them (a project's skill names its exemplar).
- **Node.js entry points** (tooling and command-line packages): one `src/app/cli.ts` per package runs an `effect/cli` `Command` tree with `Command.run(command, { version }).pipe(Effect.provide(layer), NodeRuntime.runMain())` (`NodeServices.layer`, or the package's application layer over it). A subcommand is one module, `src/app/cli/<name>-command.ts`, that wires a `features/<slice>/lib/` function and holds no logic of its own.
  - A layer that one command of the tree needs and the others do not is provided to that command with `Command.provide(command, layer)` (Effect's own form for it, `node_modules/effect/src/cli/Command.ts`), as a release tool provides `Digest.layerWebCrypto` to each of its `job <stage>` commands through one wrapper (`asJob`), and the composition root still provides what every command needs. The code wraps the command's handler in `Effect.provide`, so the layer is built only when that handler runs; the documentation does not promise it.
  - A rule that holds across several flags or arguments of a command (flags that exclude each other) goes in `Command.validate(check)` (`effect/cli`), not in the handler, as the C++ lint command of a stage refuses `--fix` beside the flags of a lint that only checks. The check gets the input the handler would get, defaults applied, and when it fails the handler does not run. A `CliError` failure is shown with the command's help, as a parse error is (`CliError.ValidationError` supplies a message); any other failure, such as a tagged error of the command's own, fails the run with that error, joins the command's error type and shows no help.
  - A generator script or a docs entry point (a page generator, a script in `scripts/` or `tooling/`) runs a bare program instead of a `Command` tree, `program.pipe(Effect.provide(layer), NodeRuntime.runMain())`, whose default report (below) suits a caller that reads only the exit code and the terminal.
    - One whose standard output is a protocol its caller decodes (a printer of JSON that a build reads and whose standard error it quotes on failure) reports as a hook runner does: `withFailureReport`, `withLayerFailureReport`, `runMain({ disableErrorReporting: true })`, and `LOGS_ON_STANDARD_ERROR` of `@microeinhundert/kit-foundation` merged into the provided layer (`Layer.provideMerge`), so that the logs of the layer's build stay off standard output too and the provide stays right before `runMain`.
    - A `Command` tree whose commands answer JSON reports the same way, and merges a `CliOutput.layerPresenter` into the layer as well: `Command.run` prints the help of an invocation it refuses on standard output, where the caller would read it for the answer. The presenter prints an `InvalidInvocation`'s help and errors on standard error and leaves every other event, help that was asked for included, to `CliOutput.defaultPresenter`.
    - A test runs it in Node and reads each stream by itself, for a refused flag, an unknown command, a failure without a message of its own and a layer that cannot be built: a test that joins the two streams passes whichever one the text is on.
  - A build script whose known failure a person reads as its message alone, after the tool's own report (a package's `tooling/pack/` build of its bundle), also runs with `disableErrorReporting: true` and its own reporter over `withLayerFailureReport`: the known failure prints as its message, any other cause as Effect prints it.
  - Every test that runs a command with `Command.runWith` and reads what it printed (the help, an error, a refusal of a flag) provides a formatter without colors (`Effect.provideService(CliOutput.Formatter, CliOutput.defaultFormatter({ colors: false }))`), best through one runner a package's tests share, so the text they read does not change with the terminal or `FORCE_COLOR`, which `turbo.json` passes through. In `packages/oxlint-config/scripts/`, a development script with a command line of its own (`lint-rule.ts`) only runs a command exported by a module beside it (`lint-rule-command.ts`), which its tests run that way.
  - A flag that may repeat (`--flow grid --flow favorites`) is `Flag.atLeast(0)` on the single flag, which parses to `readonly A[]`, empty when the flag is absent.
  - A flag whose value may start with a minus and is no plain number (`--camera -7.6,2.1,2.8`, an offset, a range) does not arrive after a space: the lexer takes only a lone `-`, a plain negative number and a text with whitespace before any `=` as a value and reads the rest as a flag of its own (`node_modules/effect/src/cli/internal/lexer.ts`), so `Command.run` prints "Missing value for flag --camera" and then "Unrecognized flag: -7.6,2.1,2.8".
    - Letters that are all short aliases the command has are read as those flags: `--since -h` prints the help and ends as a success without the handler. One that is no alias makes the whole word an unrecognized flag, as in `--since -2h` (both probed on 4.2.2).
    - Its description says to write it `--camera=-7.6,2.1,2.8`, and a test reads the refusal of the spaced form, so a change of the lexer shows.
    - The seam Effect documents for this output is `CliOutput.Presenter` ("suppress, redirect, or replace that output"): its `InvalidInvocation` event carries the help document and the errors as data. A command line that answers JSON replaces it to print a refusal on standard error whole (above); none replaces it to word one. One message for the case would take a presenter of `@microeinhundert/kit-foundation` that folds an `InvalidValue` with an empty `value` and the `UnrecognizedOption` after it into one line naming `--<flag>=<value>` and leaves every other event to `CliOutput.defaultPresenter`, provided by every entry point and by each package's shared test runner; it would not see a value read as `-h` or `-v`, which arrives as a `Help` or `Version` event.
  - A failure a person or agent should read exposes `[CliError.userMessage]`, so `Command.run` prints it once with the CLI formatter and fails with the same tag (a command line whose caller reads the message as written, such as a hook refusal that Claude Code passes to the agent, installs its own `CliOutput.Formatter`, which prints that failure as its message alone); nothing prints a failure by hand or sets `Runtime.errorReported` itself.
    - Such a failure has a `message` (what is wrong) and a `fix` (the step that clears it), and its `[CliError.userMessage]` is `withFixLine(this)` of `@microeinhundert/kit-foundation`: the message, then a `Fix:` line. A test asserts that it reached standard error once.
    - A failure of another package or of the platform (a `PlatformError`, a `SchemaError`) is mapped with `Effect.mapError`, where it enters, into one of the command line's own, never swallowed.
  - Four kinds of exit are the exceptions, each printing its own report and failing with an error that carries `Runtime.errorReported = false` and its code as `Runtime.errorExitCode`: a command whose exit code is a verdict and which printed its own report (a refusal), a command that ends with a child's exit code, a run that answered nothing (`NoVerdict`, printed by `AnswerRecord`'s check, below) and a pass-through wrapper (`house-lint`, `packages/oxlint-config/src/app/cli.ts`, every package's `lint` script).
    - A failure that `Command.run` prints may carry an exit code of its own as well, without `Runtime.errorReported`: `LintRunFailed` of `packages/oxlint-config` ends `lint:fix` and `lint:rule` with 2, so that a lint that could not run is told from problems left, which end with 1.
    - The wrapper hands its arguments to Oxlint as they are, so it reads them raw from `Stdio.args` and builds no `Command`: an `effect/cli` `Command` rejects every flag it does not define, such as the `--fix` of `npm run lint -- --fix`.
  - An entry point whose exit code is a protocol passes its own `Runtime.Teardown` (`failClosedTeardown`: 0 on success, 2 otherwise, because `defaultTeardown` exits 0 for a bare `ShowHelp`).
    - `Command.run` itself ends as a success for the built-in flags `--help`, `--version` and `--completions` before any handler runs (and for `--wizard` when the user declines to run the command it built), which the teardown cannot tell from a pass.
    - Such an entry point wraps each handler in `answering` (or records the verdict once printed with `AnswerRecord`'s `record`) and the `Command.run` in `failWithoutAnswer` of `@microeinhundert/effect-kit` over `AnswerRecord.layer`, and a run that answered nothing fails with `NoVerdict`, exit code 2 (the `AnswerRecord` section of `packages/effect-kit/README.md` shows the entry point).
    - `runMain` reports a failure that `Command.run` did not print, and every defect, with `Effect.logError` on the default logger, which writes to standard output.
    - An entry point whose caller reads only standard error, as Claude Code does for a hook that blocks, passes `disableErrorReporting: true` and reports them on standard error itself (`withFailureReport`, `withLayerFailureReport`, `exitingTeardown` and `exitProcess` come from `@microeinhundert/kit-foundation`, whose README shows the whole entry point: its `withFailureReport` is `Effect.tapCause` writing only the unreported cause with `Console.error(Cause.pretty(cause))`; an entry point whose standard output is a protocol, such as a hook runner's, wraps it in its own reporter that also provides `References.LogToStderr`, so that the logs stay off standard output).
    - `effecttsgo/strict-effect-provide` wants the provide right before `runMain`, so the reporter sits inside it, `program.pipe(withFailureReport, Effect.provide(layer.pipe(withLayerFailureReport)), NodeRuntime.runMain(…))`, and the layer's build is reported by `withLayerFailureReport` (`Layer.tapCause`), since a layer that fails to build never starts the program and would otherwise end it in silence.
    - A service's `make` therefore reads only what cannot fail; what can fail is read in the service's methods, where the command that runs them prints the failure with its fix.
    - A hook that guards nothing shares that teardown and recovers its own failures, down to defects with `Effect.catchDefect`, so it ends with 0.
  - `NodeRuntime.runMain` ends the process itself only after `SIGINT` or `SIGTERM` or for a code other than 0 (`node_modules/@effect/platform-node-shared/src/NodeRuntime.ts`: `if (receivedSignal || code !== 0) process.exit(code)`); after a success it leaves the process to the event loop, so a command line that loads someone else's code (a configuration module, a plugin) lives on for as long as that code keeps a timer or a socket open.
    - Such an entry point wraps its teardown to end the process on every code once standard output and standard error have flushed (`exitingTeardown(failClosedTeardown, exitProcess)`, which lets `runMain` hear of the code only then, since `runMain` exits at once on a code other than 0 and cuts off what a slow pipe has not taken; a test runs the bin with a configuration that keeps a timer).
  - A command tree is tested with `Command.runWith(command, { version })(args)`, and a test gives a case its own standard I/O with `Effect.provideService(Stdio.Stdio, Stdio.make({ … }))`, since `effecttsgo/strict-effect-provide` (piped) and `house/no-bare-layer-provide` (bare) reject `Effect.provide(Stdio.layerTest(…))` anywhere in tests, helpers included.
  - Where an entry point needs Node's `process` for what Effect has no API for (ending the process, the user id), the module is exempted from `no-restricted-properties` with the reason and reads the global `globalThis.process` (the one global `house/no-global-this` allows through `globalThis`), never `import … from 'node:process'`, which no exemption of `import/no-nodejs-modules` allows: Node's ESM facade of a built-in reads every own property of `process` when the module links (`syncExports` in `node:internal/bootstrap/realm`, verified on Node 26.13.1), `process.stdin` included, so a bin started with a standard input whose getter throws dies with exit 1 before any of its code runs, and a fail-closed hook (exit 2) fails open (a test starts the bin with such a standard input).
- **Browser components**: a component never runs an Effect itself. Its browser programs are Effect UI values the host runs in the app fiber: a `Command` (`Command.make`, or a `Command.Service` for one that reaches a service) issued from `update` with `$.run` and answered with a message, a `Subscription` (`Router.subscription`, `Subscription.make`) that sends messages while the Model needs it, and a mount (`Mount.make`) that runs on an element after the commit, as an enter animation does, so a browser-only program never holds the commit back. The host interrupts every one of them with the root, since they all run in the app fiber that the hydration entry forks.
- **Effect UI components** (see also the [`effect-ui`](../effect-ui/SKILL.md) playbook):
  - **Commands:** A command that reaches a service (an RPC client, any I/O), or that declares `invalidates`, `optimistic` or `writes`, is a `Command.Service`, since a `Command.make` body may require framework services only and declares none of them; `Command.make` is for a body that needs nothing else.
    - A command one component issues returns that component's own message, settling a call with a helper that maps a failure to the component's failure message and a success to its success message, as every command over the RPC client does.
    - A write two components issue is shared as options and a save function in the slice's `client/` directory with one command per issuer, never a Command in `client/` (`house/command-in-issuer-file`), whose save that is last-write-wins carries the time of its press, read at the press in the issuer's own `Command.make`, so that of two saves from separate instances the later press wins, by the browser's clock, whatever order they arrive in (an upsert `WHERE excluded.chosen_at > stored.chosen_at`).
    - A browser-only command, whose failure is no call failure, maps its own failure with `Effect.catchTag`, or, when it has nothing to report, is a silent Service with no `success` (its `invalidates` does the work).
    - When two components issue the same write, the documented route (`node_modules/@effect/ui/AGENTS.md`, "Organizing an app") shares the service method and gives each issuer its own command in its own file, answering with its own messages: the save lives in the feature's `client/` directory, from which the one issuer declares its command; a second issuer declares its own from the same service method.
    - The issuer's own command is the form to use: no `Command.match` or `Command.map` is left, and `Command.asNoop` remains only on the Router commands (`Router.push`, `Router.patchSearch`); `Command.match` would be the route for a command several components issue or a library command.
  - **Routing and props:** The root's `Router.prefetch` runs in the root's context, so the root provides the pages' query layers at the declarer and the pages reuse what it built (`Component.provide` in `Component.ts` of `@effect/ui`). A server render ships the root's props (`includeProps`) only with a rejection, the one prop the URL cannot give back; otherwise the browser reads them with the `Router.props` fallback. A choice shown before the server answers is an `optimistic` patch, shown from issue until the run ends, after which the refetch its invalidation starts settles on the saved state, so a failed save shows the saved state again; an answer that is the new state is a `writes` entry, so its query is not fetched again.
  - **Tests:** Tests build `TestHost.layer()` beneath the app layers with `Layer.provideMerge`, so the tree and the layers share its host.
    - A page or component test waits through its `HtmlPlay` steps and `play.expect`, which retry until the view matches; a command harness that drives a tree without a view waits for in-flight Command runs, fetches and loads with a `settledRuns` helper, which fails when they do not settle.
    - An `update` branch that is awkward to reach through the view, such as a submission while a run is pending, is a `Story` test, and a mount's arguments are asserted with `HtmlScene`'s `expectMount`, since mounts do not run in `TestHost`; they run only where `ssr` hydrates the markup on a DOM host.
    - Each kind of test has its own file beside the module's plain `.test.ts`, which keeps the SSR views and axe checks: `HtmlPlay` tests in `<module>.play.test.ts`, `HtmlScene` tests (and those of a scene helper built on it, listed in the rule's `sceneHelpers` option) in `<module>.scene.test.ts` and `Story` tests in `<module>.story.test.ts`, with the fixtures they share in `tests/helpers/<module>-fixtures.ts` (`house/effect-ui-test-file-kind`).
  - **Hydration:** The browser hydrates with `HtmlHydrate.hydrateEffect` in a scoped program. The entry waits for the first paint with `afterFirstPaint` and then imports that program dynamically and runs it, so compiling the app does not hold the first paint back.
    - `afterFirstPaint` waits for the next animation frame through `Effect.callback`, timed out after 100 ms with `Effect.timeoutOption` for a hidden tab that gets no frames, and then for a timer task with `Effect.sleep` of 1 ms, which runs after the frame callback, so the frame's rendering finishes first; a sleep of 0 would also post a timer task in a browser, and 1 ms keeps the wait visible under `TestClock`.
    - Effect UI's `AnimationFrames` reference cannot serve here: it comes with `BrowserHost.layer` in the app's chunk, which the entry must not load before the paint.
    - A page-lifecycle watcher ties the app fiber to the page: a `pagehide` interrupts the fiber, which releases the hydrated root, and a `pageshow` of a page the back-forward cache restored reloads it.
  - **House rules:** The component rules of `@effect/ui`'s `AGENTS.md` that the syntax tree shows are house rules:
    - one component per module (`house/one-component-per-file`)
    - each Command in its issuer's module or a feature's `client/` directory (`command-in-issuer-file`; `no-silent-command-failure` bans `Effect.ignore` in a command; `router-subscription-in-root` allows `Router.subscription` only in the root component; no rule checks how a page keys its subscriptions, but a page keys a `Subscription.make` on the values its stream is built from, `[]` when the stream reads none, as a page's stream that only reports a fact leaves `update` to read the current props and queries; `no-prop-copy-in-init` reports an `init` that copies a prop that is not named `initial…` into the Model, off until its reports are fixed)
    - no `Effect.run*` in a module with a component (`no-effect-run-in-components`)
    - no `HtmlScene.start`, `Scene.start` or `Story.start` in tests (`no-scene-start`)
    - the DOM read only in a UI kit's primitives and lib and an app's boot modules (`no-dom-outside-primitives`)
    - no `…Skeleton` components (`no-skeleton-components`)
    - message tags as past-tense facts (`past-tense-messages`)
    - a parent's message for a child's event named for the event and then the child, the same child name across one `onEmit` map and `RequestedClose<Child>` for any `onClose` and `RequestedOpen<Child>` for the `onOpen` of the `Modal`, `AlertModal` and `Sheet` wrappers (`child-named-messages`)
    - a Command's or mount's name ending in its binding (`ui-definition-name`)
    - view functions in CapitalCase (`view-function-case`) taking `(h)` or `(h, options)` as the kit's do, as does every helper that takes `h` first (`view-function-options`, `no-spread-view-children`)
    - a stateful component's directory kept to its file kinds, with its schemas in `-messages` (`component-file-kind`)
    - each Schema's type alias named after the Schema (`type ViewerModel = typeof ViewerModel.Type`, `ui-schema-type-name`)
    - the pages in `src/pages/`, named `…Page` and imported only by the app shell and the tests (`page-placement`)
    - no `Changed…` message sent right after a Story's `loaded` step, which sends it when the query has an `onChange` (`no-changed-after-loaded`)
    - `TestHost.layer()` beneath the app layers (`test-host-beneath-app-layers`)
    - A layout test gives every component a mirrored test.
- **Effect UI address state**: a page that uses its search writes it itself, as Effect UI documents (`node_modules/@effect/ui/src/Router.ts`, the module notes on `Router.patchSearch`; `ai-docs/src/10_ui/35_url-state.ts`): the root passes the page its whole route as props, typed by a subset of the route union (`LibraryPageRoute = AppRoute.subset(['Home', 'Library'])`), and the page runs `Router.patchSearch(AppRoute, route, patch).pipe(Command.asNoop)` on its own route (a patch that replaces the history entry, and one that patches only the filter that changed, so two changes issued before the route comes back both land, and passes its value as it is, since a route prints no param equal to its decoding default).
  - The new route comes back through the root as props.
  - The root relays no search patch, and a page's `Requested…` events are left for what only the root does, such as leaving the page.
  - Its tests assert the patch with `.resolve(patchedImage(route, image), 'navigated')` in a `Story` or `HtmlScene` and read the written URL in an `HtmlPlay` from the history its Router runs on (a recording history with an `entries()` reading).
  - The history is built in each build of the layer, never when the layer value is made: pass `url` to `Router.memory`, or call `Router.memoryHistory` inside `Layer.unwrap(Effect.sync(…))` or `Layer.suspend`, since a history made at module scope or passed into a returned layer is shared by every build, one per test under `buildPerTest` (`house/no-shared-memory-history`).
  - A page may import the route union to print a link; a feature, below that layer, cannot (the application's hexagonal-architecture rule).
  - A correction that follows from fetched data, such as naming the neighbour of an image that left the listing, comes from a `Subscription.make(name, deps, build)` keyed on the value named and its replacement, never from a query's `onChange`: the server render drops a Command issued from `update` (`Command.ServerCommandIssued`, which fails `ssr`), while a Subscription other than a query watch never runs on the server.
- **Browser boundaries**: only the boot modules run effects detached, exempt from `house/no-detached-effect-run` (each listed with its reason in the package's lint exemptions): a page's hydration entry, which forks the app fiber with `Effect.runFork`, and its page-lifecycle watcher, which interrupts that fiber on `pagehide`, and a widget's entry, which forks the one fiber that mounts `WidgetApp` and keeps it running in the host frame. Where `house/no-effect-promise` bans `Effect.promise`, a promise whose rejection is meant as a defect takes `Effect.tryPromise({ try, catch: Cause.die }).pipe(Effect.catch(Effect.failCause))`, which gives the same `Die` cause as `Effect.promise`; `catch: Cause.die` alone fails with the `Cause` itself, which the same rule reports (`Effect.tryPromise` with that `catch` and no `Effect.catch(Effect.failCause)` step in the `pipe` that follows it), and tests write plain `Effect.promise`.
  - That idiom fits only such a rejection; one the page expects and recovers from is a typed failure.
  - A chunk's dynamic import is one: it rejects when the connection drops or a deploy retired the hashed chunk the page names, so the chunk loader fails with a typed `HydrationChunkUnavailable` (which spreads `FAILURE_FIELDS`, since `house/no-encoded-failure-cause` bans a `Schema.Defect` cause and a string `cause` in `X.make({…})` or `new X({…})`) and reloads the page once, marking the reload in `sessionStorage` so a chunk that keeps failing does not reload in a loop.
  - `node_modules/@effect/ui/AGENTS.md`, "Code splitting", advises a `vite:preloadError` listener that reloads; reloading on the rejected import is equivalent, because Vite's preload helper rethrows the error after it dispatches that event (`handlePreloadError` in `node_modules/vite/dist/vite/node/chunks/node.js`).
  - The storage is read through a lazy accessor inside the `Effect.try`, since a browser that blocks site data throws from the `sessionStorage` getter itself, and a mark that cannot be read or written is logged as a warning; the entry still logs the failure.
- **A React hook's effect**: a React page has no app fiber, so a hook of it that needs an effect (a delay, a count, a promise turned into an outcome) runs it itself, exempt from `house/no-detached-effect-run` as a boot module is, and owes the fiber an end: it runs `Effect.runFork(effect, { signal })` with the signal of an `AbortController` that the cleanup of its `useEffect` aborts, and a handler's run aborts the one before it where a later call replaces an earlier one.
- **Strict indexing**: `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are on. Read indexes with `Array.head`/`Array.get`/`Record.get`, and the first or last element of a `NonEmptyArray` (such as a `String.split` result) with `Array.headNonEmpty`/`Array.lastNonEmpty`, never by a number-literal index (`house/no-array-index-read` reports `parts[0]` of a known array, a call's result or a `const` bound to one; read an element of a tuple with `Tuple.get`; the rule accepts a `Predicate.isTupleOf` or `isTupleOfAtLeast` guard, and `Array.isReadonlyArrayNonEmpty` for the first element, in the declaring function) and never by destructuring (`house/no-array-destructuring` reports a property read, an `?? []` fallback or a defaulted element; `house/prefer-non-empty-element` reports `head`/`last` on a split).
  - Lift the `Option`s with `Effect.fromOption` in generators; `Option.all([a, b])` turns two optional reads into one optional tuple.
  - `Record.get` and `Record.has` infer the key type from the record, so an exact-key table (`as const`, `satisfies`) rejects a `string` key and a dictionary annotation loses its keys: a static table read by a key that is not a literal is a `LookupTable` of `@microeinhundert/effect-kit` (`packages/effect-kit/README.md`), `LookupTable.make({ … })` once (`LookupTable.make<Key, Value>({ … })` for a table that must cover a union, `LookupTable.make<Entries>({ … })` when the value type differs by key, never `satisfies` or `as` on the entries) and `table.lookup(key)` for any string, `table.get(key)` for a key of the table, `table.isKey(input)` to narrow one, `table.toEntries()` to walk every entry (`house/prefer-lookup-table`).
    - `house/no-known-value-widening` reports explicit type arguments that widen a table at a `Record` call, and a `Schema.Literals` argument that is a call or a name; `house/prefer-lookup-table` also requires the entries of `LookupTable.make` inline, without `satisfies` or `as`.
- **Inline code snippets**: a multi-line template literal (a config file, a script, JSON, a module a test or the code writes) is indented with the code around it and tagged with `unindent` of `@microeinhundert/effect-kit` (`packages/effect-kit/README.md`), which drops the empty first line, the blank last line and the shared indentation, and keeps interpolated values as they are; the snippet itself follows the repository's formatter settings (TypeScript, JSON) or the shell style of the other scripts. `house/require-unindent` reports a template literal that continues at column 0; `@microeinhundert/oxlint-config`, which `@microeinhundert/effect-kit` lints with, indents its snippets without the tag.
- **Unsafe APIs**: `Layer.makeMemoMapUnsafe` (the memo map shared by the runtime and the Effect HTTP handlers) is the one `*Unsafe` constructor that allocates state, once per application in its factory, because the memo map must exist before any runtime does.
  - State that every request of a process shares (on Workers, of an isolate) is a layer service built inside its layer instead, which that memo map builds once for the runtime and the router: the line of requests behind a permit is a `Ref.make` in `Layer.effect` provided in the application layer, and a test gets a fresh line from the service's `make`.
    - The blocks of rate-limited providers are the same kind of shared state (a `Ref` in a `Layer.effect`), and so is a token kept by `Effect.cachedWithTTL` inside a provider's layer effect until a minute before it expires.
  - `DateTime.makeUnsafe` (which throws on an invalid input instead of failing in the error channel; each use passes a value known to be valid) is used in a few named modules, stand-ins and test fixtures, besides the narrower allowances of named test files and helpers (`Ref.getUnsafe`, `Deferred.doneUnsafe` and `SecureRandom.randomBytesUnsafe`).
    - `HttpServerResponse.jsonUnsafe` (which throws on a value that cannot be serialised; it is given a value that always can) is used only in the error-response module.
    - `Queue.offerUnsafe` is used only inside a DOM listener or a `ResizeObserver` callback.
  - A method read from a value is reported too, named with a leading dot in the rule's `allow` option (`fiber.pollUnsafe()` is `.pollUnsafe`, `time.nowUnsafe` is `.nowUnsafe`).
    - A package allows `.currentTimeMillisUnsafe` and `.nextDoubleUnsafe` in the modules Effect calls synchronously, outside any effect (the callbacks of a `Tracer`, a `Logger` and an `ErrorReporter`), and `.monotonicTimeNanosUnsafe` in the one that gives synchronous code a deadline. A test's stand-in clock, which answers from the clock it stands in for, is allowed both readings.
  - Randomness always comes from the `SecureRandom` service, including the id of a reported defect, so a request's services and a tool caller's context carry it.
- **Language-service suggestions**: a suggestion of the Effect language service (`effect(preferTypedSchemaDecoder)`, TS377112) fails `typecheck` on purpose (`packages/typescript-config/README.md`); apply it, never route around it with an untyped API. It sees only a direct call, `Schema.decodeUnknown*(S)(value)`: a decoder bound to a module constant (`const decode = Schema.decodeUnknownEffect(S)`) and applied later to an `S.Encoded` value slips past it, so choose `Schema.decodeEffect(S)` at the binding whenever its callers pass typed input.
- **Option in generators**: `yield* option` does not type-check inside `Effect.gen` here; lift it with `yield* Effect.fromOption(option)` (fails with `NoSuchElementError`), or with the failure of an empty one as its second argument, `Effect.fromOption(option, () => failure)` (`Effect.fromOption(() => failure)` as a pipe step), never an `Effect.mapError(() => failure)` of the `NoSuchElementError` right after nor an `Option.match` that only fails on none and only succeeds with the value (`house/prefer-from-option-on-none`). `Effect.fromOption` calls its failure with no argument, so a mapping that reads the `NoSuchElementError` as its cause (`(cause) => …`, or one passed by name such as `Effect.mapError(failure)`, which the rule leaves alone) either stays or passes a cause of its own (``Effect.fromOption(() => failure(`unexpected pixel format ${format}`))``).

## Decision rules

- **Reusable effectful function**
  - Use: `Effect.fn('Service.op')(function* …)`, or `Effect.fnUntraced` in hot paths and small helpers
  - Not: `(x) => Effect.gen(…)` wrappers (`house/no-effect-gen-wrapper`); `Effect.fn(function* …)` without a span name, which opens no span but captures a stack frame, and a span name put together at run time (`house/effect-fn-span-name`)
- **Inline effect**
  - Use: `Effect.gen(function* …)`
  - Not: `pipe(Effect.flatMap…)` chains
- **Service definition**
  - Use: `Context.Service<Self>()(id, { make })` or `Context.Service<Self, Port>()(id)` + `static layer`
  - Not: `Context.Tag`, `Effect.Tag`, `Effect.Service`
- **Service with default value**
  - Use: `Context.Reference<T>(id, { defaultValue })`
  - Not: `FiberRef`
- **Typed error**
  - Use: `Schema.TaggedError<Self>()('Tag', fields)`
  - Not: `new Error`, `throw`, string failures
- **Error that wraps sub-causes**
  - Use: `reason: Schema.Union([...])` + `Effect.catchReason(s)`
  - Not: a new error class per call site
- **Catch all typed errors**
  - Use: `Effect.catch`
  - Not: `Effect.catchAll` (v3)
- **Catch by tag**
  - Use: `Effect.catchTag('A', f)` / `catchTag(['A','B'], f)` / `catchTags({…})`
  - Not: `if (e._tag === …)` in `Effect.catch`
- **Error to value**
  - Use: `Effect.result` (gives `Result`), `Effect.exit`
  - Not: `Effect.either` (v3)
- **Pure fallible logic**
  - Use: `Result.gen`, `Result.succeed`/`fail`
  - Not: `Either`, exceptions
- **Untrusted input**
  - Use: `Schema.decodeUnknownEffect(S)` (or `…Result` in pure code, `…Option` where only success matters); `Schema.decodeEffect(S)` when the input is already typed as `S.Encoded` (a `string` for `Schema.fromJsonString`)
  - Not: `JSON.parse`, `typeof`, casts
- **JSON text**
  - Use: `Schema.fromJsonString(S)`
  - Not: `JSON.parse` / `JSON.stringify`
- **Encoding a value**
  - Use: `Schema.encodeEffect(S)` (or `…Option`, `…Result`) for a value typed as `S.Type`, which every value is for `Schema.Unknown` (`Schema.encodeOption(Schema.fromJsonString(Schema.Json))` for a `Schema.Json` value); `Schema.encodeUnknownEffect(S)` only where the value is wider than `S.Type` and the encode is its check (a cursor assembled from a record of every provider's position, checked against what a cursor may hold)
  - Not: `Schema.encodeUnknown…` of a value already typed as `S.Type`, which hides a type error behind a runtime one. No rule checks it: Oxlint's JS plugins see no types, so a review catches it
- **Absence**
  - Use: `Option`, `Effect.fromNullishOr`, `Result.fromNullishOr`
  - Not: `null` checks (a project's documented exceptions, such as nullable row fields, are in its own conventions)
- **Branching on a union or literal**
  - Use: `_tag`: `Match.valueTags` / `Match.tag(…)` + `Match.exhaustive` or `Union.match`; another discriminator (`kind`, `type`): `Match.discriminatorsExhaustive(field)({ … })`; a literal union: `Match.when(…)`/`Match.whenOr(…)` + `Match.exhaustive`.
    - Over a closed union the rest is named too, so a new member fails the type check instead of falling into a fallback: `Match.whenOr('auth', 'invalid', 'network', f), Match.exhaustive`, not `Match.orElse(f)`.
    - `Match.orElse` only for open input (a `string`, a number, a struct of flags, the oxc AST's node and operator unions, a platform union such as `File.Type` or an HTTP body) or an optional value, which need no comment, and for a closed union whose rest no pattern narrows to (a readonly array: `Array.isArray` called without a type argument narrows to a mutable one, so a readonly one stays in the rest, as it does behind the pattern of a `Match`; called with the type of its argument, `Array.isArray<Tree>(tree)`, it narrows to the array of that union, a readonly one too), which keeps `orElse` with a comment saying why.
    - No rule checks it: Oxlint's JS plugins see no types, and neither the Effect language service nor Oxlint's type-aware rules check a `Match` pipeline (`typescript/switch-exhaustiveness-check` covers `switch` only), so a review catches a new `Match.orElse` over a closed union (`house/prefer-effect-match` reports literal ternaries and `if`s;
      - a single two-way ternary over one comparison belongs in a named helper with an early return, a chain or a ternary over several literals of one value in a `Match` (`Match.whenOr`);
      - it also reports `Match.value` of a boolean that ends in `Match.orElse`: a boolean has two cases, which an `if` with an early return says)
  - Not: non-exhaustive `if` chains, literal ternaries
- **Time**
  - Use: `DateTime.now`, `Clock`, `Duration` constructors (`Duration.seconds(2)`; a span constant holds a `Duration`, converted with `Duration.toSeconds`/`toMillis` only at the wire), `Effect.sleep`, and `Effect.delay(effect, duration)` for an effect after a pause (`house/prefer-effect-delay`); `Effect.timed` or `Clock.monotonicTimeNanos` for elapsed time (`house/no-wall-clock-elapsed`)
  - Not: `Date.now()`, `setTimeout`, duration strings (`house/no-duration-string`), numbers named for a unit
- **Sizes in bytes**
  - Use: `ByteSize` constructors (`ByteSize.mebibytes(9)`, `ByteSize.kibibytes(64)`), compared with `ByteSize.isLessThanOrEqualTo`, `ByteSize.min` and the other orderings, and printed with `ByteSize.format` (`system: 'binary'` labels a power of 1024 `KiB`, `MiB`, `GiB`).
    - A configured size is text decoded by `Schema.ByteSizeFromString` (`'10 GiB'`, `'1.5 GB'`).
    - Code the browser loads is the exception: `effect/ByteSize` adds about 1.3 KB gzipped to a browser bundle, so there a size is a count of bytes and is printed with a label function that gives the same text as `ByteSize.format` with `precision: 1`; `house/no-byte-arithmetic` lists the files that write sizes by hand for it, each with its reason, and a browser build can fail when it holds `effect/dist/ByteSize.js`.
    - `FileSystem.File.Info.size` is already a `ByteSize` (a `bigint`): a number of bytes an API or arithmetic takes comes from `ByteSize.toNumber` (an `Option`, none above `Number.MAX_SAFE_INTEGER`), or from `ByteSize.toNumberUnsafe` of a constant or of a size bounded first, such as a read length `ByteSize.toNumberUnsafe(ByteSize.min(info.size, MAX_ENTRY_SIZE))` for `file.readAlloc`.
    - `ByteSize` and its Schemas (`Schema.ByteSize`, `ByteSizeFromString`, `ByteSizeFromNumber`, `ByteSizeFromBigInt`) are `@stability unstable` in effect 4.2.2: read their source again when Effect is upgraded, since a minor release may change them
  - Not: arithmetic on 1024 or `1_048_576` spelled out (`house/no-byte-arithmetic`), `toFixed` labels, a `KB` or `MB` that means a power of 1024, `Number(size)` of a `bigint` (`house/no-number-constructor`), a fixed read cap where the file's own size is known
- **Retry/repeat/poll**
  - Use: `Effect.retry(Schedule…)`, `Effect.repeat`, `Stream.fromEffectSchedule`
  - Not: loops with sleeps
- **A resource taken after a wait (a lock)**
  - Use: `Effect.acquireRelease` around the one attempt that takes it, with the retry and the timeout around the scoped resource (`buildLock` of `packages/bundle-freshness`)
  - Not: the wait inside the acquire, which is uninterruptible by default, so a run that waits could not be stopped
- **Batching lookups**
  - Use: `Request.Class` + `RequestResolver.make` + `Effect.request`
  - Not: hand-rolled DataLoader
- **Per-key resources (user, tenant)**
  - Use: `LayerMap.Service`
  - Not: `Map<string, Runtime>`
- **Calling Effect from foreign code**
  - Use: `ManagedRuntime.make(layer)` or `HttpRouter.toWebHandler` at module scope
  - Not: `Effect.runPromise(effect.pipe(Effect.provide(...)))` per call when a layer is reused
  - Except: a build tool's configuration, at its module scope or in a hook (a Vite plugin, a React Router `buildEnd` or `prerender`), provides the platform layer on each run (`Effect.provide(NodeServices.layer), Effect.runPromise`), since the configuration has no place to dispose a runtime and the layer acquires nothing until it is used
- **Follow state across polls**
  - Use: `Stream.paginate(first, poll)` returning `[[value], Option<next>]`; `Effect.sleep` inside `poll` paces it
  - Not: `Stream.repeat` with mutable cursors
- **Request-scoped context on a stream**
  - Use: `Stream.unwrap(Effect.map(open, (ctx) => Stream.provideContext(stream, ctx)))`
  - Not: providing context per element
- **Fan-out events**
  - Use: `PubSub` + `Stream.fromSubscription`
  - Not: ad-hoc listener arrays
- **Secrets**
  - Use: `Config.Redacted` / `Redacted.make`, read with `Redacted.value` at the edge
  - Not: plain strings in logs
- **Random/crypto**
  - Use: `SecureRandom`, `Aead`, `Digest`, `Mac` (`effect/crypto`)
  - Not: `crypto.randomUUID`, `crypto.subtle`
- **Browser↔server data**
  - Use: `effect/rpc` (`RpcGroup`, `RpcClient`) answering Effect UI's `Query.Service` reads and `Command.Service` writes
  - Not: `fetch` + hand-built JSON
- **Invalidating queries**
  - Use: one `Query.Tag` per kind of change; a query lists every tag it shows, a command invalidates only its own, or the whole query when exactly one query shows the change
  - Not: one tag for everything, which refetches unrelated queries
- **Type guards**
  - Use: `Predicate.*`, `Schema.is(S)`
  - Not: hand-written `isRecord`

## Idioms and anti-patterns

Service, layer and traced operations:

```ts
const make = Effect.gen(function* () {
  const draftAccess = yield* DraftAccess;

  const generation = Effect.fn('GenerationAccess.generation')(function* (ref: GenerationRef, message?: string) {
    yield* draftAccess.composition(ref.draftId);
    const generations = yield* Generations;
    const found = yield* generations.get(ref);

    return yield* domain(() => {
      return requireVisibleSingleGeneration(found, message);
    });
  });

  return { generation };
});

export class GenerationAccess extends Context.Service<GenerationAccess>()('@microeinhundert/<package>/features/generations/lib/generation-access/GenerationAccess', { make }) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
```

Errors: always `return yield*` a failure so control flow ends.

```ts
const readDraft = Effect.fn('Drafts.read')(function* (draftId: DraftId) {
  const found = yield* drafts.find(draftId);

  // correct
  if (Option.isNone(found)) {
    return yield* new DraftNotFound({ draftId });
  }
  // incorrect: execution continues, type narrowing lost
  //   yield* Effect.fail(new DraftNotFound({ draftId }));
  // incorrect: escapes the error channel as a defect
  //   throw new Error('Draft not found');

  return found.value;
});
```

`Effect.fn` takes combinators as extra arguments after the body, which apply to each call's effect inside its span; the function it returns has no `.pipe`, so piping it is a type error that throws at runtime (`house/no-effect-fn-pipe`):

```ts
const send = Effect.fn('Mailer.send')(function* (to: string) { … }, Effect.mapError(toMailerError));
```

Decode at the boundary, never cast:

```ts
// correct: typed SchemaError in the error channel
const acceptedBody = HttpIncomingMessage.schemaBodyJson(AcceptedSubmissionSchema);
// incorrect: unchecked cast
const body = (await request.json()) as { key: string };
```

Outbound wire shapes: return domain values from use cases and encode them at the boundary through a schema
(`Schema.encodeEffect(S)`, or `Schema.fromJsonString(S)` for JSON text, or `HttpServerResponse.schemaJson(S)` built at module scope for an HTTP response). Verified in 4.2.2:

- Struct encoding drops keys the schema does not declare and emits keys in field order, so one presented value
  can be encoded through a full schema and a narrower one (`S.mapFields(Struct.omit([...]))`) for a summary.
  Overriding a spread field keeps its original position, which keeps hydrated prop order stable.
- `Schema.Uint8ArrayFromBase64` encodes bytes as base64 (`data` of a draft card thumbnail, `DraftCardThumbnailSchema`).
- Domain fields and every wire or storage shape a project owns share one camelCase name ([Naming](../../../docs/conventions/naming.md#data-fields)), so own
  boundaries map no keys. `Schema.encodeKeys` renames keys only at a foreign seam: in an adapter of a third-party API (`id →
  providerId`, `polling_url → pollingUrl`) and where a schema writes a foreign tool's own line format. `encodeKeys` also wraps a `Schema.Class` (it only needs `.fields`); its output
  has no `.fields` (read `.to.fields`), so all renames of one schema go in one mapping, applied last.
- `Schema.Struct({ ...GenerationRefSchema.fields, … })` makes every view of a generation a structural `GenerationRef`.
- A view narrows a nested domain value by its field schema (`input: Schema.optionalKey(Schema.Struct(Struct.pick(
  GenerationInputSchema.fields, ['prompt'])))`), so the card is `Struct.pick(record, [...])` and keeps the record's
  layout; nothing is copied out of `input`.
- Absent stays absent: MCP results (`structuredContent`, `_meta`, the text summary's JSON) encode with `Schema.toCodecJson`, which writes a `Schema.optional` key holding
  `undefined` as `null`; own schemas use `Schema.optionalKey`, whose Type admits no `undefined`. Never set an optional key to `undefined` (`Struct.pick` copies only present keys); a value
  that can be cleared is an `Option` stored as `Schema.OptionFromOptionalKey(X).pipe(Schema.withConstructorDefault(
  Effect.succeedNone))`, which omits the key for `None` and lets `make` leave it out.
- Spreading a `Schema.Class` instance is rejected by `typescript/no-misused-spread`; take its fields with
  `Struct.pick(instance, Struct.keys(Class.fields))`.
- `effect/ai` `McpSchema` (`CallToolResult`, `TextContent`, `ImageContent`, `ResourceLink`) builds MCP tool
  results with `.make(...)`; `McpServer` uses a tool's `success` schema as `structuredContent`. Plain JSON
  tools go through `Toolkit` + `McpServer.toolkit`; a result with images or resource links needs
  the `addTool` method of the `McpServer.McpServer` service (see `references/official-platform.md` for the MCP wire details, read in 4.1.4 and rechecked on 4.2.2 only where it says so).

Inbound wire shapes decode straight into the domain shape the use case takes; no mapping function sits between them.
Read in 4.1.4 `_(unverified on 4.2.2: the APIs named below still exist there, their behaviour was not rerun)_`:

- An input names its fields as the domain does and is a schema of its feature's `model/`, so a tool that addresses a
  generation and adds fields takes a model schema built with `addressedInput({ … })` (`EditRequestSchema = addressedInput({ instruction: Schema.String })`), and its use case takes the decoded value as its one parameter
  (`FollowUps.edit(request: typeof EditRequestSchema.Type)`). Tool parameters and RPC
  payloads accept any `Schema.Constraint`, so they take a transformed schema directly, and the published JSON schema
  is its encoded side (keys keep the field order).
- A domain value that inputs extend is a `Schema.Struct`, not a `Schema.Class`: a `Struct` Type is structural, so
  `Ref.mapFields(Struct.assign({ offset }))` decodes into a value that _is_ a `GenerationRef` carrying the extra field,
  and JSON-hydrated page props are valid values. A `Class` would need an instance and fail on plain objects.
- An optional input with a default decodes the default: `X.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0)))`;
  the encoded (published) side stays optional, the use case takes a plain `number`. The default is an `Encoded`
  value: for a schema whose Type and Encoded differ, encode the domain default once at module scope
  (`UNPROJECTED = Schema.encodeEffect(GroupProjectionSchema)(projectMembers([]))`).
  `withDecodingDefaultTypeKey` takes a Type default but applies `toType` to the field, dropping its decoding
  transformation, so it fits only schemas whose Type and Encoded agree.
- A partial update is `Schema.Struct(Struct.pick(FIELDS, [...])).mapFields(Struct.map(Schema.optionalKey))`.
- A helper that builds a schema around one it is given takes it as `<Value, Encoded>(schema: Schema.Codec<Value, Encoded>)` and leaves its result to inference: `return Schema.Struct({ value: schema })` over `Schema.NumberFromString` then encodes to `{ value: string }`. Checked against 4.2.2's declarations:
  - `Schema.Schema<Value>` names the decoded side alone: the `Encoded` and the services of what the helper builds are `unknown`, and decoding it fails to compile with `'unknown' is not assignable to type 'never'`.
  - `Schema.Codec<Value>` sets `Encoded` to `Value`, so it refuses every schema that transforms, such as `Schema.NumberFromString`.
  - A helper that names neither side in a type of its own can take the whole schema, `<Field extends Schema.Constraint>(schema: Field)`, which also keeps the services a schema needs.
- `Schema.Literals` and `Schema.Union` take an inline tuple (or one kept by `as const` or `Tuple.make`): a widened array is "unsupported despite being accepted by the signature" (`node_modules/effect/src/Schema.ts`, the gotchas of `Union` and `Literals`). A key set known only at run time is a `Schema.declare` with a membership guard (`LookupTable`'s `keys`), which exports as an unconstrained JSON Schema (`toJsonSchemaDocument`'s gotchas): keep it out of a schema that is exported as JSON Schema, such as an MCP tool's input or output, and use `Schema.Literals([…])` there.
- A field that holds any JSON value is `Schema.Json`, not `Schema.Unknown`, where its annotations must reach the JSON Schema: `Schema.Unknown.annotate({ description })` loses the description (the canonical JSON codec adds a transformation for `Unknown`, which drops the annotations of its source), and `Schema.Json.annotate({ description, examples })` keeps them (`Schema.OptionFromOptionalKey(Schema.Json.annotate({ examples: ['toolu_01ABC123'] }))`; the full list of where an annotation survives is in [JSON Schema](references/official-schema.md#json-schema)).
- Every id kind is its own brand built from the shared identifier pattern (`UserIdSchema`, `DraftIdSchema`,
  `RequestIdSchema`), so ids of different kinds cannot be swapped and
  an input decodes its ids into their brands at the boundary; fresh ids come from `newId(DraftIdSchema, random)`.
  Other domain values that travel as text are branded the same way in the model file of their concept, with the
  rule they follow as checks where the model can state it (a key's format, an element id's pattern, an opaque cursor). A brand without a check marks provenance only (a storage key, a third-party job id or polling URL, which the adapter checks before every request that carries the API key).
- An absent optional echoed in an answer stays absent (`Schema.optionalKey` on both sides, spread the input), never
  `null`.

Other anti-patterns:

- Wrapping a service method in another `Effect.gen` just to rename it; return the method directly.
- Calling `Effect.runPromise` inside an effect (nested runtimes lose interruption, tracing and services).
- `Effect.interrupt` to model cancellation (a cut-off job in a fake, a cancelled request): it fails the effect with an interrupt cause, which a cause handler upstream (`Effect.catchCause`, `Effect.ignoreCause`, `Effect.sandbox`) recovers, so the code after it runs on; it does not interrupt the fiber. Fork the work (`Effect.forkChild`) and stop it with `Fiber.interrupt` from outside, which no handler inside can carry past.
- `Effect.provide(layer)` deep inside library code; provide at the composition root or test boundary.
- `Effect.orDie` / `Effect.die` on expected failures; reserve defects for programmer errors at foreign boundaries.
- `Schema.Any` / `Schema.Unknown` for data you then inspect; model it.
- Accessors like `Service.method(...)` (v3 `Effect.Tag` proxies); use `yield* Service` or `Service.use(f)`.
- A generator that only looks up a service and calls it; use `Service.use((service) => service.op(x))` or `Service.useSync(f)` (under `Effect.fn('name')`, keep the wrapper and pass an arrow that returns `Service.use(…)`, since `Effect.fn` accepts a plain Effect and dropping it would lose the span; under `Effect.fnUntraced` or `Effect.gen`, drop the wrapper, piping any extra `fnUntraced` arguments onto the returned call), and build a layer from a dependency with `Layer.effect(Tag, HttpClient.HttpClient.useSync((httpClient) => new Adapter(httpClient)))`.
- `null` from a port; adapters convert foreign `null` once (`Option.fromNullOr`) and ports return `Option`. Run an effect on an optional value with `Effect.transposeOption(Option.map(found, f))`, lift it into a guard with `Result.fromOption(found, onNone)`.
- `() => { return constant; }`, a constant being a literal, a binding that does not change or a member of an `effect` import (`() => Effect.void`, `() => Result.failVoid`); use `Function.constant(x)`, `Function.constTrue`, `constFalse`, `constNull`, `constUndefined` (also for `void 0`), and `constVoid` (an empty body or a bare `return`) (`house/prefer-function-constant`; `Function.constant<T>(x)` keeps a widened return type). Keep a lambda when the value must be read at call time (component props), and where a fresh `[]` or `{}` is made per call: the function argument of `Effect.sync`, `Effect.suspend`, `Effect.orElseSucceed`, `Layer.sync`, `Layer.suspend`, `Stream.sync`, `Stream.suspend`, `Stream.orElseSucceed`, `Sink.sync`, `Sink.suspend`, `Channel.sync`, `Channel.suspend`, `Array.makeBy`, `Chunk.makeBy` and `Iterable.makeBy`, as `effect` imports name them (also a bare imported `sync`); a `.sync` of any other object is reported.
- A function that returns a boolean condition of three or more `&&`/`||`/`!` operands (or binds one to a name), or nests predicates in `Option.exists`/`Array.some` lambdas: name each check as a small `Predicate.Predicate<A>` (or `Refinement`) with a one-line doc comment and chain a fixed set with `pipe(first, Predicate.and(second), Predicate.and(third))` or `Predicate.or`
  - which keep the refinement type only when both sides are refinements (otherwise the result is a plain `Predicate`, and `Predicate.compose` feeds a refinement into the next check and keeps it)
  - (`Predicate.every([…])`/`some([…])` are for a list known only at run time, and `house/prefer-predicate-combinators` rejects them over an array literal, as it does a `Predicate.and`/`or` call nested in the first argument of another)
  - test a list's length with the Effect guards, never a `.length` comparison (`Array.isReadonlyArrayEmpty`, `Array.isReadonlyArrayNonEmpty`, `Predicate.isTupleOf(xs, 1)` for an exact length, `Predicate.isTupleOfAtLeast(xs, 2)` for a minimum; the length of a string or a byte buffer is not a list's), check fields with `Predicate.Struct({…})` and match a discriminated node with `Match.discriminator` or a shared refinement (`isNodeOfType`, `isIdentifierNamed`) so narrowing survives (`isUnary` in `packages/oxlint-config/src/features/helper-tables/lib/effect-overloads.ts`).
  - A guard clause (`if (a || b || c) { return … }`) is control flow, not a returned condition, and stays when its operands narrow what follows.
  - `house/no-long-boolean-expression` enforces the operand count on a returned, arrow-bodied or bound expression (a `const` declared inside a function as a plain name and bound to a `&&`/`||` join counts its operands where it is used; module-level and destructured constants do not), and `house/prefer-predicate-combinators` rejects the array-literal and nested-call forms, and a predicate callback of `Array.some`, `Array.every`, `Option.exists` or `Option.filter` whose `&&`/`||` body nests another `some`, `every` or `exists`.
- A hand-written check that `effect/Predicate` has a guard for: `x === null`/`!== null`, `=== undefined`/`!== undefined`, `== null`, `=== null || === undefined`, `typeof x === 'string' | 'number' | 'boolean' | 'bigint' | 'symbol' | 'function'` (not `typeof` of a name no binding declares, such as `typeof process`), `typeof x === 'object' && x !== null`, `'key' in x` and `x instanceof Error | Date | RegExp | Map | Set`; use `Predicate.isNull`, `isNotNull`, `isUndefined`, `isNotUndefined`, `isNullish`, `isNotNullish`, `isString` (and the other primitives), `isObjectOrArray`, `hasProperty(x, 'key')`, `isDate`, `isRegExp`, `isMap` and `isSet` (`house/prefer-predicate-guard`).
  - `x instanceof Error` is `thrownError(x)` of `@microeinhundert/effect-kit` in `src/**`, where `house/no-predicate-is-error` reports `Predicate.isError`, and `isError` in a test.
  - Narrowing is not always the same: `isObjectOrArray` narrows to a record of unknowns or an array of unknowns where `typeof x === 'object' && x !== null` keeps the declared object type (`isObject` and `isReadonlyObject` also exclude arrays), and `hasProperty(x, 'key')` narrows to `x` with an `unknown` `key` where `'key' in x` keeps the union members that declare it; the type check shows where that matters.
  - `instanceof Promise` has no guard: `isPromise` checks for a callable `then` and `catch`, so it admits objects that are no `Promise`, and the guard for any thenable is `isPromiseLike`.
  - `Boolean` as a callback is `Predicate.isTruthy`, and a lambda that only passes its parameter to a guard (`(x) => isFoo(x)`) is the guard itself (`house/prefer-predicate-callback`).
  - A lambda that only negates or joins guards is `Predicate.not`, `and`, `or`, and one whose guards each check a different field of its parameter (`isFoo(x.a) && isBar(x.b)`) is `Predicate.Struct({ a: isFoo, b: isBar })` (`house/prefer-predicate-combinators`).
  - A function type `(a: A) => boolean` is `Predicate.Predicate<A>` and `(a: A) => a is B` is `Predicate.Refinement<A, B>` (`house/prefer-predicate-type`; a type with more parameters, optional ones, type parameters or an assertion is left alone).
  - For a method reference (`codec.preservedMetadata`), `Predicate.isNotUndefined(codec.preservedMetadata)` fails `unbound-method`; `Predicate.hasProperty(codec, 'preservedMetadata')` checks that the key is present, which equals `!== undefined` only under `exactOptionalPropertyTypes` (as here), where an optional key is never present as `undefined`.
  - A function Playwright sends to the page (`page.evaluate`, `addInitScript`, `waitForFunction`, `$eval`, `$$eval`, and the functions of an in-page module) travels as source text and may use no import or module constant, `Predicate` included, so those functions keep their plain checks and `house/no-import-in-page-function` rejects a reference to the module.
- An arrow function that only steps its parameter by one (`(n) => n + 1`, `1 + n`, `(n) => n - 1`, also as a block with one `return`): use `Number.increment` or `Number.decrement` (`BigInt.increment` and `BigInt.decrement` for `1n`), and for a ref replace the whole `MutableRef.update(ref, (n) => n + 1)` call (or `update(ref, Number.increment)`) with `MutableRef.increment(ref)`, `decrement`, `incrementAndGet`, `decrementAndGet`, `getAndIncrement` or `getAndDecrement` by `update`, `updateAndGet` or `getAndUpdate`
  - pass the ref, or the bare function in place of a data-last call (`house/prefer-number-step`, `house/prefer-mutable-ref-step`; the first reports the form even where the Effect UI docs show it, and has no type information, so a string concatenation `(s) => s + 1` is reported too: disable it there with a reason).
  - `Option.isSome(Option.fromNullishOr(x))` and `Option.isNone(...)` (also `fromNullOr`, `fromUndefinedOr`): use `Predicate.isNotNullish`, `isNullish`, `isNotNull`, `isNull`, `isNotUndefined`, `isUndefined`, also for `pipe(x, Option.fromNullishOr, Option.isSome)`, `.pipe(Option.isSome)` and `flow`, and as the bare callback for `(x) => Option.isSome(Option.fromNullishOr(x))` (`house/prefer-nullish-predicate`).
- `as const`; build a tuple or fixed list with `Tuple.make(…)`, a value with literal fields with its schema's `make`, and read a list of literals from `Schema.Literals(…).literals` (`house/no-as-const`).

Adapter classes and generic functions (the `Effect.fn`, `Effect.when` and `Effect.repeat` claims probed on 4.2.2):

- A multi-step operation of an adapter class is a traced field: `readonly add = Effect.fn('SqlCompositions.add')({ self: this }, function* (composition) { … }, Effect.mapError(failure))`. `{ self: this }` binds `this` without a `this` parameter (which `eslint/max-params` would count). A one-step delegation stays a method that returns the effect, as `change` does over `changeStored`. `change` is generic, so `changeStored` stays a module-level `Effect.fn` function (written when `Effect.fn` lost type parameters, see the next item; a generic traced field now keeps them).
- Field initializers only capture `this`, so they may read constructor-assigned fields at call time, but `perfectionist/sort-classes` orders a field after the fields it references, and public fields sort before private ones; a public operation that needs a private field moves to a module-level function that takes the dependency (`UserStorage`).
- `Effect.fn` keeps a generator's type parameters in every form checked on 4.2.2 (plain, annotated with `Effect.fn.Return<A, E, R>`, and the `{ self: this }` overload: `<T>(x: T) => Effect<T[]>` stays generic). Earlier 4.1 releases lost them unless the generator was annotated, and with `{ self: this }` even then; code written for that keeps its module-level `Effect.fn` functions, and a new generic operation may be a traced field.
- A deadline, scope or timeout that wraps every call is passed as an `Effect.fn` combinator (`Effect.scoped`, a curried `withDeadline(deadline)`, `Effect.ignore()` called with no arguments). Each combinator is called as `(effect, ...args)` with the arguments of the call, so a catch or timeout inside the span can name the input: `Effect.fn('loadConfig')(function* (path: string) { … }, (effect, path) => Effect.mapError(effect, (cause) => new ConfigUnreadable({ cause, path })))`.
- A limit within one process is a `Duration` counted on the monotonic clock: `deadlineAfter(limit)` with `timeLeft`, or `forAtMost(limit)` on a schedule (`@microeinhundert/effect-kit`). A deadline that is stored, or compared with a time from elsewhere, is a `DateTime` and its budget a `Duration`: `DateTime.addDuration(yield* DateTime.now, wait)`, `DateTime.distance(now, deadline)`, `Duration.isPositive`, `Duration.clamp`. A schedule's `now` metadata is epoch milliseconds; compare it through `DateTime.makeUnsafe(now)`.
- `Effect.matchEffect` only sees typed failures. A query's failed `AsyncResult` carries a `Cause`, so its interruption or defect arrives there too, beside a typed failure; read the typed failure with `Cause.findErrorOption` and give the rest one fallback. A command yields no `AsyncResult`: its body maps a typed failure to the component's message with `Effect.match`, and a body that leaves a typed error gives an unmatched Command, which `$.run` rejects (`@effect/ui` AGENTS.md, "Command results"). Where a handler must always run in an effect, fold with `Effect.matchCauseEffect` the same way.
- `Effect.when(program, condition)` takes an effectful condition, so a plain boolean is lifted with `Effect.succeed`: `Effect.when(emptySiteState, Effect.succeed(Array.isReadonlyArrayNonEmpty(scenario)))`.
- `Effect.repeat(effect, { schedule, times, until })` needs a concretely typed `until`; the generic `Function.identity` makes the result's error and requirements `unknown`, so pass `Function.identity<boolean>`.
- A choice the code makes is a `Schema.TaggedUnion` built where it is decided (`DeletionTargetSchema.cases.Group.make(…)`) and branched with its exhaustive `match`: data-first where the value is at hand (`DeletionTargetSchema.match(target, { … })`), data-last only as a function value where none is (`export const title = DeletionTargetSchema.match({ … })`, or an argument of `Array.map`), never piped (`pipe(target, DeletionTargetSchema.match({ … }))` and `DeletionTargetSchema.match({ … })(target)` fail `house/prefer-union-match-data-first`, which recognises a plain-identifier receiver that neither `effect` nor `@effect/ui` provides, so `Command.match({ … })` of `@effect/ui` and a member receiver such as `Ui.Command.match({ … })` are not reported).
  - A read-only contract an application publishes may be one too, with its `_tag` on the wire; an input a client sends stays a plain struct.
  - The exception is an internal value that is never encoded or decoded, or a case that holds a union of Schema classes: it is a `Data.TaggedEnum` built with `Data.taggedEnum` (`SaveOutcome`, `JpegScanStep`), since a Schema constructor rebuilds a member value as the first union class whose fields it satisfies.
  - An internal value held in a field of a `Schema.TaggedError` or another Schema class is a `Schema.TaggedUnion` all the same, so the class's constructor can check it, never a `Schema.declare` over a hand-written guard.
  - A case without fields is written `readonly Written: { readonly [Key in never]: never }` (built as `SAVE_OUTCOME.Written()`), the one form `no-empty-object-type`, `ban-types`, `no-generated-empty-object-type` and `readonly-types` all pass (`{}`, `Record<never, never>` and `Readonly<Record<never, never>>` each fail one), not a hand-written `_tag` union (`house/prefer-tagged-enum` reports one given to `Data.taggedEnum` and any type alias that is a union of `_tag` object types) and not a field the case does not need.
- A union whose discriminator is a stored column or a published field other than `_tag` is a `Schema.Union` of plain
  structs piped through `Schema.toTaggedUnion('kind')`, branched with its exhaustive `.match` in the same two forms:
  listing rows. Listing cards are narrowed with the union's `guards`. A stored body that
  omits the discriminator decodes it with `Schema.tagDefaultOmit('single')`.
- A wire default belongs in the decoding schema, never `?? x` after decoding.
  - A third-party value that may be absent or `null` decodes to an `Option` (`Schema.OptionFromOptionalNullOr(X)`, plus `withConstructorDefault(Effect.succeedNone)` so fakes can leave it out), so foreign `null` stops at the adapter; a constant the foreign wire needs is `Schema.Literal(x).pipe(Schema.withConstructorDefault(Effect.succeed(x)))` filled by `.make`, and a constant it omits is `Schema.tagDefaultOmit(x)`.
  - A response is decoded straight into the domain value by a codec in the adapter (`api/`) derived from the domain schema: the domain holds `Schema.Option(X)` (constructor default none) and the codec overrides the field with `OptionFromOptionalNullOr(X)` (`mapFields(Struct.assign(…))`), renames the foreign keys with `encodeKeys({ providerId: 'id', pollingUrl: 'polling_url' })` and fills an omitted constant with `tagDefaultOmit` where the domain has `Schema.tag`, so the domain never sees a foreign key name or `null`.

Lint interactions (`npm run check`):

- Answer every failure of a program in one place with `Effect.match({ onFailure, onSuccess: Function.identity })`, `Effect.matchEffect` or `Effect.catchTags`; an outcome taken with `yield* Effect.result(effect)` only for `Result.match` to fold is `yield* Effect.match(effect, handlers)`, or `Effect.matchEffect` where the match is yielded (`house/no-result-match-after-effect-result`); `Effect.catch` handles one typed failure channel as a whole (the Promise lint rules that would misread it, `promise/valid-params` and `promise/prefer-await-to-then`, are off).
- `effecttsgo/missing-concurrency-option` requires an explicit `concurrency` on `Effect.forEach` and `Effect.all`, so `{ concurrency: 1 }` stays even though sequential is the default.
- `typescript/unbound-method` rejects point-free schema constructors (`Effect.map(uuid, schema.make)` in `newId`); keep the lambda.

Lint-clean forms for new Effect code (each form was linted once as a real file; write these first, the rules reject the natural spellings one round at a time):

- **A branch on a tag, a field or a string** is a `Match`, not an `if` that returns or a ternary (`house/prefer-effect-match`):

  ```ts
  Match.value(fault).pipe(Match.discriminator('type')('File', Function.constant('a file')), Match.discriminator('type')('Directory', Function.constant('a folder')), Match.exhaustive);
  Match.value(kind).pipe(Match.when('file', Function.constant(1)), Match.orElse(Function.constant(0)));
  ```

  `Match.discriminator('type')` needs a union of object types, one member per tag; a single interface with a literal-union field is a type error. A result that is a constant is `Function.constant(x)`, not `() => x` (`house/prefer-function-constant`).

- **`Effect.filter` and `Effect.forEach`** each take an explicit `concurrency`, as every function of `Effect` does that runs an effect per element:
  - `effecttsgo/missing-concurrency-option` checks `Effect.forEach` and `Effect.all`, and `house/require-iteration-concurrency` checks `Effect.filter`, `filterMapEffect`, `partition`, `validate` and `replicateEffect`. Its fix writes the default out, one at a time. It reports only what the file shows: an imported predicate of `Effect.filter`, or two names in a call that is neither yielded nor piped, are yours to give a `concurrency`.
  - `Effect.filter` with a predicate that returns a plain boolean runs no effect and takes no options: use `Array.filter`.
  - `Effect.filterMapEffect` collects its results in the order they complete once more than one runs at a time.

  ```ts
  Effect.gen(function* () {
    const kept = yield* Effect.filter(entries, isEmpty, { concurrency: 1 });
    const sizes = yield* Effect.forEach(kept, (entry) => Effect.succeed(entry.size), { concurrency: 4 });
  });
  ```

- **The first element an effect picks** is `Effect.findFirstFilter(items, (item) => Effect.map(check(item), Result.fromOption(Function.constVoid)))`, which stops at the first match (`Effect.findFirst(items, check)` for an effect that answers a `boolean`; both run one element at a time), never `Array.findFirst(Function.identity)` or `Array.findFirst(Option.isSome)` over the results of an `Effect.forEach` or `Effect.all`, which runs the effect for every element after the match too, so a failure there fails the whole search (`house/prefer-effect-find-first-filter`).
- **A `yield*` is never a call argument** (`effecttsgo/yield-in-call-argument`): `Array.length(yield* read())` fails; bind it first, `const sized = yield* read();`, then `Number.increment(sized.count)`.
- **An object literal has a line break after its opening brace** (`house/require-multiline-objects`), and the fix is two steps: `npm run -s lint --prefix <package> -- --fix <files>` breaks only that line (`{` and `concurrency: 1 });` are left over), then the formatter lays the object out: the harness runs it where the fix leaves no problem, and `npx vp fmt <files>` from the repository root is yours where it leaves one. Write an object literal multi-line from the start (the examples above are shortened to one line).
- **An optional value that a branch produces** is read after early returns (`if (Option.isNone(first)) { return Option.none<string>(); }`, then `first.value`), not from `Effect.if` with `Effect.undefined` in one branch followed by `info?.name`. `Effect.if` is no Effect 4 API (`Effect.when` replaces it), so such code types as `any` and reports `no-unsafe-member-access` and `outdated-api`, and leaves an `unknown` context in the tests.
- **Passing an optional value on to an optional property** adds the property only when the value is present, with no `| undefined` on the property (`house/no-optional-undefined`): `if (Option.isNone(label)) { return base; } return { ...base, label: label.value };`, in a named helper or the enclosing block-bodied function. `{ ...base, label: Option.getOrUndefined(label) }` sets the property to `undefined` and needs the `| undefined` the rule bans, and a conditional spread is what `house/no-conditional-empty-object-spread` reports.

## Rules from the Effect audit

Each rule below failed or partly held in an audit against the installed Effect documentation (run by the [`effect-auditor`](../../agents/effect-auditor.md) agent) and was then fixed across the codebase.
The mechanically detectable ones are enforced by house lint rules
(`house/no-detached-effect-run`, `no-effect-promise`, `no-catch-cause`, `no-inline-codec`, `no-fork-in-layer`, `no-encoded-failure-cause`, `no-discarded-failure-cause`, `no-unreported-defect-cause`
(an inline `matchCause*`/`catchCause*` failure handler that reads its cause only through `Cause.findError`/`findErrorOption` needs a `tapCause*` or `tapDefect` before it),
`tagged-error-reason-union`, `prefer-match-status`, `no-unsafe-effect-apis`, `effect-fn-span-name`, `require-service-of`, `no-redundant-test-services`, `no-manual-scope-transfer`, `no-swallowed-config-error`,
`no-swallowed-file-system-error`
(a recovery applied directly to a `FileSystem` call, `exists` included: `orElseSucceed`, `option`, `ignore`, a recovering inline handler of `catch`/`catchTag`/`catchTags`/`catchReason`/`catchReasons` of `PlatformError`, or a blind `match`; an inline handler that returns `Effect.fail`/`Effect.die` is allowed; the forms it leaves out are listed in the `@microeinhundert/oxlint-config` README),
`no-silent-command-failure`,
`require-user-scoped-sql`
(a statement is scoped by `user_id` in its `WHERE`, `ON CONFLICT` target or insert columns, by `this.userId` in an interpolation, or by `helper(this, …)`/`this.method(…)` naming `user_id` or listed in the rule's option),
`prefer-record-is-empty`, `no-manual-semaphore-permits`, `no-semaphore-in-workers`, `require-child-process-force-kill`, `require-process-grace-constant`, `require-pubsub-shutdown`, `require-child-process-extend-env`, `no-raw-child-process-spawn`, `no-raw-git-command`, `prefer-run-bounded-process`, `require-child-process-stdin`, `effect-ui-test-file-kind`, `no-effect-run-in-components`, `test-host-beneath-app-layers`, `no-immediate-data-last-call`, `no-unchecked-number-text`, `no-untyped-folder-walk`, `no-stale-file-system-stand-in`, `no-copied-check-id`, `no-module-scope-failure`, `prefer-pipe`, `prefer-tap-cause`, `pick-captured-context`); this table records the documentation behind each one.

- **A failure's `cause` never crosses a wire**
  - Effect documentation: `Schema.Defect`: an `Error` encodes to `name`, `message` and optional `cause`
- **A field read from its own column never reaches `body` or a wire**
  - Effect documentation: `SchemaGetter.omit`: a getter that always returns `None`, used to exclude a field during encoding; a schema built from the record's `fields` omits it too
- **Run effects on the application runtime, also from foreign callbacks**
  - Effect documentation: AGENTS.md "ManagedRuntime": build one runtime and use it wherever imperative execution is needed; `Effect.runPromiseWith`, `Stream.toReadableStreamWith`
- **Narrow a captured context before providing it**
  - Effect documentation: `Context.pick`: a new context holding only the picked services; `Effect.context` captures the whole context of the fiber, whatever its type argument says (scope, parent span, log annotations, loggers), which `Effect.provide` and the other `provideContext` functions then re-provide; `house/pick-captured-context` reports it (known gap in the last column)
  - Known gap: the rule follows only a variable, the `Effect.map`, `Effect.flatMap`, `Effect.andThen` and `Effect.tap` handler (data-first or first step of the `.pipe` method), an `Effect.contextWith` handler, a direct argument and the expression body of a `Layer.syncContext` thunk; an Effect built from a variable (`Layer.effectContext(Effect.succeed(services))`), a block-body thunk (`() => { return context; }`), the function form `pipe(capture, …)`, a context that leaves the function (as `openedUserData` handing it to `asUser`), other handlers and later pipe steps are not followed, so pick at the capture
- **`Effect.promise` only for Promises that cannot reject**
  - Effect documentation: `Effect.promise`: "The Promise must not reject"
- **Leave the request scope's transfer to the web handler**
  - Effect documentation: `HttpEffect.scopeDisableClose` Gotchas: without `scopeTransferToStream`, finishing or aborting a body does not release request resources, and the host must close the scope on every path, including failures and interruption; implementation fact (`toWebHandlerWith`, `HttpEffect.ts` lines 443-447 of 4.2.2, not a documented contract): the handler applies `scopeTransferToStream` itself to every body it sends and not to one it omits (`HEAD`, 204, 205, 304), so a handler that transfers by hand leaves the scope, and the provider fetch it holds, open on a `HEAD`, whose body is never started. `house/no-manual-scope-transfer` bans `scopeTransferToStream` and `scopeDisableClose` (`bannedMembersRule` resolves `effect` and each submodule entry point (`effect/http`, `effect/sql`, …) to one path, so a rule lists `Owner.member` once)
- **Report a defect before translating it**
  - Effect documentation: `Effect.catchDefect`: report or translate defects at integration boundaries; `catchCause`: defects usually should not be recovered; `house/no-catch-cause` bans `catchCause*` and `ignoreCause` of `Effect`, `Stream`, `Channel`, `Sink` and `Layer` outside the boundaries that report every cause, and allows `tapCause*`, which observes a cause and leaves it as it was unless the observer itself fails
  - A best-effort effect that must not change the result, such as the write of a diagnosis in a finalizer, where Effect's docs suggest `Effect.ignoreCause`, drops its failures with `Effect.ignore` and its defects with a `catchDefect` that logs them, `Effect.catchDefect((defect) => Effect.logWarning('<event>').pipe(Effect.annotateLogs('problem', causeProblem(defect))))` (or `Effect.tapDefect(<log>)` before `Effect.catchDefect(Function.constant(Effect.void))`), since `house/no-unreported-defect-cause` reports a `catchDefect` that ignores its defect; unlike `ignoreCause`, it lets an interruption through
- **Build codecs once**
  - Effect documentation: Schema basics: reuse parsers instead of rebuilding them for every request
- **No background fiber in the shared runtime**
  - Effect documentation: `HttpRouter.toWebHandler` Gotchas: prefer request-local work over indefinite background execution. Effect says it of Workers; `house/no-fork-in-layer` holds every package to it
  - A method of a service that a layer makes may fork with `Effect.forkChild`, whose fiber ends with the caller's fiber, with `Effect.forkScoped`, whose fiber ends with the scope the caller runs the method in and may outlive the call, or with `Effect.forkIn` into a scope the caller passes or one the method opens and closes (`house/no-fork-in-layer` lets all three, whether the method is written in the service's object or named there, `Jobs.of({ start })`)
  - It may not where the method provides the layer's scope or its captured context, a scope it makes and never closes or one it forks from either, or where the layer calls the method itself: the fiber then lives as long as the runtime, as one of `forkDetach`, of `forkIn` into the layer's scope or of a run of a fiber collection does there too
- **Bound waits on shared work**
  - Effect documentation: `HttpRouter.toWebHandler` Gotchas: bound waits for shared work with request-local timeouts
- **`provide` keeps a dependency private, `provideMerge` exposes it**
  - Effect documentation: `Layer.provideMerge`: prefer `provide` when the dependency should stay private
- **Read a service instead of an `*Unsafe` constructor**
  - Effect documentation: `SecureRandom.randomBytesUnsafe`: for where a service cannot be read; elsewhere use the service
- **Span name matches the function name**
  - Effect documentation: `Effect.fn` guide: "The name string should match the function name."
- **`layerNoDeps` and `layer`; `Service.of` for literals**
  - Effect documentation: Layer composition guide; service guide: return an instance using `Service.of`
- **Tests release what they acquire and do not re-provide the test services or a scope**
  - Effect documentation: `Effect.acquireRelease` releases as its scope closes, also when the body failed; `it.effect` runs with the test clock and console, and so does `layer(…)` unless it passes `excludeTestServices: true`, while a top-level `it.live` provides no test services, so providing `TestClock.layer` or `TestConsole.layer` there is allowed (`@effect/vitest` `internal.ts`); a Scene or Story runs without a runtime, layers or a host (`HtmlScene.make` and `Story.make` require only `Scope`), so its file opens no `layer(…)` block with a `TestHost.layer()` (`describe` and `it` are enough); `it.effect` and `it.live` run their body with a `Scope` that closes per run (per generated sample for `.prop`) (`@effect/vitest` `index.ts`), so no body is wrapped in `Effect.scoped`
- **Stopping a child process has a time limit**
  - Effect documentation: `ChildProcess` `KillOptions.forceKillAfter`: without it, termination waits for the process with no time limit; the value is effect-kit's `PROCESS_GRACE` or `WRITE_GRACE` (`house/require-process-grace-constant`, in `src`, tests, tooling and scripts)
  - Where the house rule applies it: `scripts/lint-run.ts` (`packages/oxlint-config/`, shared by the commands of `lint-rule-command.ts` and `lint-fix-command.ts`)
- **A spawned process sets `stdin`**
  - Effect documentation: `ChildProcess.make` options: `stdin` defaults to `"pipe"`, also when given `undefined` (`ChildProcess.ts`; `NodeChildProcessSpawner.ts`), and the spawner never closes a pipe nothing writes to (`NodeChildProcessSpawner.ts`), so a child that reads its standard input blocks; set `stdin: 'ignore'` where the child reads nothing, `'inherit'` or a stream where it does. `make(command, args?, options?)` and `make(command, options)` are told apart at run time by whether the second argument is an array (`ChildProcess.ts`), so a name bound to an array is the arguments, not the options. A command that is the destination of `ChildProcess.pipeTo` has its `stdin` replaced by the source's stream only when `to` is absent or `'stdin'`; `to: 'fd3'` keeps the destination's own `stdin` (`NodeChildProcessSpawner.ts`; `house/require-child-process-stdin`)
  - Where the house rule applies it: the spawns of `packages/oxlint-config/` tests and of its `scripts/lint-run.ts` (which the commands of `lint-rule-command.ts` and `lint-fix-command.ts` run Oxlint through), which reads each run's standard error apart
- **A spawned process that sets `env` sets `extendEnv` too**
  - Effect documentation: `ChildProcess.make` options: `extendEnv` defaults to `false`, so `env` replaces the inherited environment and the child has no `PATH` (`ChildProcess.d.ts`, "Without `extendEnv: true`, providing `env` replaces the inherited child environment"); a test that spawns `node` this way hangs until its timeout instead of failing at the spawn; pass `extendEnv: true` to add variables, `extendEnv: false` where the replacement is meant; `ChildProcess.setEnv` (data-first or in a pipe) writes `env` the same way, so the `make` it is applied to carries `extendEnv` (`house/require-child-process-extend-env`)
  - Where the house rule applies it: every `ChildProcess.make` call of the workspace
- **Child processes are spawned only through the shared process primitive of `@microeinhundert/effect-kit`, or `ChildProcessSpawner`'s helpers (`string`, `lines`, `streamString`, `streamLines`: they discard `stderr` until `stdout` ends, unless `includeStderr`), except in the two places of `@microeinhundert/oxlint-config`, which cannot depend on it**
  - Effect documentation: A piped `stdout` or `stderr` that nobody reads fills its pipe and blocks the child, and one read to its end before the other leaves the second full.
    - Whether a raw handle is drained is a property of how data flows through the code, which no lint rule can prove (a handle passed to a function, a stream held in a variable and an interrupted read all defeat the syntax tree), so the primitive owns the handle and reads every piped output concurrently to its end (`runBoundedProcess` with `readUntil: 'exit'` until the command has exited and its output is quiet, though a program it left behind holds the pipe open), and the helpers drain what they do not return (`ChildProcessSpawner.ts`, `make`)
    - `house/no-raw-child-process-spawn` bans `spawn` elsewhere, also `yield*` of a `ChildProcess.make` command (a call or a tagged template, in place or bound to a `const`), which spawns it; a command given to an `Effect` function that runs it is not followed ([the accepted gaps](../../../packages/oxlint-config/docs/accepted-gaps.md))
    - It bans the service's `exitCode` as well, which fails with a raw `PlatformError` when a signal ends the process; `runProcess` returns the exit code and fails with the typed `ProcessSignalled` then
    - `ChildProcessSpawner.make` implementations are allowed
    - The modules that spawn are those of `runProcess` (which `runBoundedProcess` runs through) and `streamProcessLines` (allowed in `packages/effect-kit/vite.config.ts`), and the tests' `toolRun` (`tests/helpers/tool-run.ts`, which `oxlintRun` and the stylesheet check run through), the root-lint test and `scripts/lint-run.ts` of `@microeinhundert/oxlint-config`, which cannot depend on the primitive, are allowed in that package's `vite.config.ts`
    - In a module of a `tests/` folder the rule also bans `string` and `lines`, which drop the standard error and the exit code, so a failing command shows only a missing substring: a test runs its process through `runProcess` and asserts on its exit code and outputs
- **A process is bounded by a deadline through `runBoundedProcess`, not an Effect timeout of `runProcess`**
  - Effect documentation: this is a project choice, not a defect of the timeout: `Effect.timeoutOrElse` (`Effect.ts`, "Gotchas") interrupts the source and waits for its finalizers, and the Node spawner (`NodeChildProcessSpawner.ts`) signals the child and kills it after `forceKillAfter` on that interruption, so a timed-out `runProcess` is stopped with the same grace; what differs is the outcome
  - Where the house rule applies it: `house/prefer-run-bounded-process` reports `runProcess` piped into or passed to `Effect.timeout`, `timeoutOption` or `timeoutOrElse`, so that every caller gets the one closed outcome of `runBoundedProcess` (`ProcessUnfinished` with a `ProcessTimedOut` reason) instead of its own `TimeoutError`, `Option.none` or `orElse`; several runs that share one deadline are each given the time left until it (`timeLeft`), and none is started once that is zero
- **An Effect UI component runs no effect itself**
  - Effect documentation: `@effect/ui` AGENTS.md: side effects are Commands and Subscriptions "that the runtime runs for you"; `Effect.run*` and its `*With` variants, imported under any name, bypass that runtime
  - Where the house rule applies it: `no-effect-run-in-components` (every module that defines a component)
- **Each Effect UI test file is of one kind**
  - Effect documentation: `@effect/ui` AGENTS.md: test a component's logic as a `Story`, its view as a `Scene` and a wrapper with its headless part as a `Play`
  - Where the house rule applies it: `effect-ui-test-file-kind`: `*.play.test.ts`, `*.scene.test.ts`, `*.story.test.ts`; a story or scene file opens no `layer(…)`, since `Story` and `Scene` run as pure functions with no runtime, Layers or host (`Story.ts`, `Scene.ts` module headers; `ai-docs/src/10_ui/50_testing.ts`)
- **`TestHost.layer()` goes beneath the app's layers**
  - Effect documentation: `TestHost` Gotchas: provide the host beneath the app's Layers, as in `Backend.layer.pipe(Layer.provideMerge(TestHost.layer()))`; a Layer merged beside it runs its fibers on the default scheduler, and `settle` can return before they do
  - Where the house rule applies it: `test-host-beneath-app-layers`: `appLayer.pipe(Layer.provideMerge(TestHost.layer()))` in play and content tests
- **Apply a data-last helper of a data module only as a function value, never on the spot (`house/no-immediate-data-last-call`)**
  - Effect documentation: `String` helpers (`node_modules/effect/src/String.ts`): a helper that takes arguments besides the string (`endsWith`, `includes`, `slice`, `match` and the rest) is data-last, so apply one with `pipe(file, String.endsWith('.ts'))`, never as `String.endsWith('.ts')(file)`.
    - Nearly all of them are also duals that take the string first (`replace`, `replaceAll`, `startsWith`, `endsWith`, `includes`, `slice`, `padStart`, `padEnd`, `match`, `matchAll`, `indexOf`, `lastIndexOf`, `localeCompare`, `concat`, `split`, `at` and the rest), so `String.replaceAll(text, '\\', '/')` and `String.slice(text, 0, 8)` type-check like their `pipe` forms
    - A split piped straight into a join (`String.split(a)` then `Array.join(b)`, or the native `.split(a).join(b)`) is `String.replaceAll(a, b)` where `a` is a non-empty string literal or a regular expression literal without a capturing group (one takes the `g` flag) and `b` a string literal without a `$`, which `replaceAll` expands and a join keeps (`house/prefer-string-replace-all`, which reports only those)
    - `normalize`, `toLocaleLowerCase` and `toLocaleUpperCase`, whose argument is optional, are data-last only
    - `match`, `indexOf` and `lastIndexOf` return an `Option` and `repeat` normalises its count, unlike the native methods
  - `dual` (`Function.dual`): a dual helper also takes the data first (`Predicate.isTagged(value, 'Tag')`, `String.split(value, '/')`), and a dual called with its data is not on the spot (`Option.getOrElse(maybe, f)(…)`); a constructor that returns a function (`Array.makeEquivalence`) is built once in a module constant
  - Where the house rule applies it: `DATA_MODULES` in `packages/oxlint-config/src/app/lint/no-immediate-data-last-call.ts`; a helper that takes its configuration first and returns a `dual` (`Option.containsWith(equivalence)(self, a)`, `Order.min(order)(a, b)`; `CONFIGURED_DUALS`, generated from the installed Effect) is not reported, except when its result is called again (`Option.containsWith(equivalence)(a)(self)`); `String.endsWith('.ts')` as a value stays (`Array.filter(files, String.endsWith('.ts'))`)
- **Make a helper call whose subject is a `pipe` a step of that pipe (`house/prefer-pipe`)**
  - Effect documentation: `Function.dual` (`node_modules/effect/src/Function.ts`) and the `dual` helpers of the modules of `effect` (`Array`, `Option`, `String`, `Effect`, `Layer`, `Stream`, `Scope`, `Context`, `Schema`, `cli/Flag`, …) and of the other Effect packages the workspace imports: `@effect/platform-node` (`NodeRuntime.runMain`, which `effect`'s `Runtime.makeRunMain` builds as `dual((args) => Effect.isEffect(args[0]), …)`), `@effect/ui` (`Command.map`, `as`, `match`, `afterRefetch`, `UiStruct.evolve`, `Mount.map`) and `@effect/ai-anthropic`. A dual takes its data first or last, so `Option.getOrElse(pipe(xs, Array.head), f)` is `pipe(xs, Array.head, Option.getOrElse(f))`, and `Array.sort(pipe(…), order)` is `pipe(…, Array.sort(order))`
    - The same holds for the method form (`xs.pipe(…, Option.getOrElse(f))`).
    - A unary helper of `effect` that takes its data alone is a step by name (`String.trimEnd(pipe(…))` is `pipe(…, String.trimEnd)`, likewise `Array.fromIterable`, `Option.getOrThrow`, `Layer.build`, `Flag.optional`); the other packages list no unary steps, and `NodeRuntime.runMain(pipe(…))` is `pipe(…, NodeRuntime.runMain())`, since a bare `runMain` step fails `strict-void-return`.
    - `Effect.fromOption` is both: a dual with an optional `onNone` that returns the error (`internal/effect.ts`: `args.length >= 2` or `Option.isOption(args[0])`) and a unary step over a `pipe` (`Effect.fromOption(pipe(…))`), though as a `from…` constructor it is no step of a nest (below).
    - A call counts as data-first only when the syntax tree proves it: it passes more arguments than the widest data-last overload takes (`Effect.forEach(pipe(…), f, { concurrency: 1 })`, whose data-last form takes `(f, options)`), or as many as the dual's `args.length >= N` or number asks for; or the helper is one whose dual tells its forms by the first argument and whose data-last form takes an options object or a literal first (`isEffect(args[0])` with `forkChild`-like or `runMain` declarations), read from the declarations.
    - Only the alternatives of a predicate joined by OR count as proof: `isStream(args[0]) && isStream(args[1])` (`Stream.merge`) proves nothing alone.
    - A first argument a `pipe` can build (a string, a number, a boolean, a function, an array, a template literal, a `Scope`) is no proof from the declaration, so the helpers whose data-last form takes one first are on a reviewed list with a one-line reason each (`REVIEWED_HELPERS` of `effect-signatures.ts`), and each is proven by its argument count alone: a call with more arguments than the data-last form takes (`Effect.catchTag(pipe(…), 'Tag', f, orElse)`, `Effect.replicateEffect(pipe(…), 3, options)`) is reported, and one that fits the data-last form stays, whether its `pipe` is the effect (`Effect.catchTag(pipe(…), 'Tag', f)`, `Effect.withSpan(pipe(…), 'name')`) or the data-last name or count (`Effect.withSpan(pipe(prefix, String.concat('.load')))`).
    - Only `Effect.catchTags`, `forkChild`, `forkDetach` and `forkScoped` (a record of handlers or an options object first) are told by the first argument alone, as are the helpers whose declarations show an options object or a literal there.
    - What cannot be proven without types stays: a dual that tells its forms by `isEffect(args[1])` (`Effect.zip(other.pipe(…), { concurrent: true })`, `race`, `zipWith`) takes a `pipe` as the `that` of its data-last form, so only the count rule reports it; `HttpClientRequest.bodyText(pipe(parts, Array.join('\n')))` and `Effect.forEach(pipe(…), f)` (whatever `f` is) stay, and so do a helper bound to a local name first and a call with a spread.
    - Constructors that wrap a value (`Effect.succeed`, `Option.some`) take no data and stay.
    - A nest of more than two data-first calls is reported too (`nestedCalls`), and so is a nest of two in which both calls take the subject alone (`nestedSteps`: `Effect.exit(Effect.scoped(task))`, `HashMap.endMutation(HashMap.beginMutation(map))`) over values with a `pipe` method (Effect, Option, Result, Stream, Chunk, HashMap, HashSet), written `task.pipe(Effect.scoped, Effect.exit)`.
    - A step is a unary helper of the generated `UNARY_STEPS` table; a constructor is none (`CONSTRUCTORS` and the `from`/`make` prefixes of `prefer-pipe.ts`: `Option.some(Option.some(value))`, `Option.toArray(Option.fromUndefinedOr(value))`, `Effect.scoped(Effect.suspend(build))` stay), nor is a data-last call (`Effect.andThen(Effect.fail(error))` stays) or a call that takes more than the subject (`Effect.map(Effect.exit(task), f)` stays), and two calls over arrays, strings or records stay (`Array.reverse(Array.sort(items))`).
    - A nest is reported once, at its outermost call, and a call over a `pipe` inside a nest of steps is part of it.
    - `effecttsgo/missed-pipeable-opportunity` is off in the preset: it reports every two-deep nest, data-first calls with more arguments included, and its fixes undo `house/no-pipe-flat-map`.
    - `Array.reduce` and `Array.reduceRight` take the `pipe` form like any other dual (`pipe(…, Array.reduce(initial, f))`); the preset turns off `unicorn/no-array-reduce`, which reads that data-last call as the native method and refuses it with advice to write a `for` loop.
  - Where the house rule applies it: `packages/oxlint-config/src/shared/lib/effect/effect-helper-names.ts`, generated by `npm run generate:effect-helpers` (`packages/oxlint-config/scripts/generate-effect-helpers.ts`) from the syntax trees (`oxc-parser`) of every module of the installed `effect/src`, `@effect/platform-node`, `@effect/ui` and `@effect/ai-anthropic` (`HELPER_PACKAGES` of `src/shared/lib/effect/effect-packages.ts`; the helpers of the last three are listed as `@effect/ui/Command.map`) except `internal/` and the folder indexes, including aliased exports (`export { catch_ as catch }`), the `dual` predicates of `internal/*.ts` and the alias chain into other packages (`@effect/platform-node-shared`, `effect/Runtime`)
    - `tests/shared/lib/effect/effect-helper-names.test.ts` fails when the installed Effect and the tables differ, naming the stale tables and the entries added and removed across them
    - `tests/shared/lib/effect/effect-helpers.test.ts` probes the installed runtime independently of the parser (each listed dual returns a function from one argument fewer; every dual of the pure data modules is listed)
    - The configured-dual probe only checks the listed members (each returns a function, and that a function again) except the two `SCHEMA_CONFIGURED` ones, which need a schema to build, so it finds a false member but no missing one, and a builder whose result is callable passes it: `OVERLOADED_ONLY` keeps the six known plain overloads out
- **Check a text before a number is read from it (`house/no-unchecked-number-text`)**
  - Effect documentation: `SchemaTransformation.numberFromString`: decoding "coerces the string to a number like `Number(s)`", so blank text is 0 and `0x10` is 16; `Schema.isStringFinite` or a `Schema.isPattern` on the text goes before it
  - Digits alone (a count, a process id, a time a program printed) are read with `DigitsNumberSchema` of `@microeinhundert/effect-kit`
  - Known gap: `Number.parse` coerces the same way and is for text a pattern has matched already; no rule sees whether one has, since the match is mostly in another expression, so a review checks it ([Types and data](../../../docs/conventions/types-and-data.md#schemas-at-the-boundary))
- **Walk a folder by the own type of each entry (`house/no-untyped-folder-walk`)**
  - Effect documentation: `FileSystem.readDirectoryEntries`: "Types describe entries, not symlink targets", and `"Unknown"` "is allowed when the listing cannot determine the type"
  - Where the house rule applies it: `filesBelow`, `filesAndLinksBelow` and `folderEntries` of `@microeinhundert/effect-kit` (`packages/effect-kit/src/shared/lib/folder-walk.ts`), which look at an `Unknown` entry with one `lstat`
- **A stand-in file system rebuilds the methods derived from the one it replaces (`house/no-stale-file-system-stand-in`)**
  - Effect documentation: `FileSystem.make`: it derives `exists`, `glob`, `readFileString`, `stream`, `sink` and `writeFileString` from the core methods it is given, so a spread of a file system keeps the six on the methods of the one it copies
  - Where the house rule applies it: `overridingFileSystem` of `@microeinhundert/test-kit`
- **The id of a check comes from its reviver (`house/no-copied-check-id`)**
  - Effect documentation: `SchemaRepresentation.isIntReviver`: the reviver for persisted `isInt` checks, one per check of `Schema`, whose `id` is the check's id in a document; a copy written by hand is tied to nothing, so a rename fails in silence
- **A failure is built where a run fails (`house/no-module-scope-failure`)**
  - Effect documentation: `Effect.failSync`: "The error-producing function is evaluated each time the effect is executed", where `Effect.fail(error)` in a module constant fails every run with the one object, whose stack names the load of the module
  - Known gap: the rule follows a call to a function of the same file that builds one whatever its input, itself or through another, not to a helper of another module
- **An effect on a failure that is handed on is a tap (`house/prefer-tap-cause`)**
  - Effect documentation: `Effect.tapCause`: "Use this to log or inspect typed failures, defects, and interruptions"; a branch on `Exit.isFailure` runs for a defect too, so `Effect.tapError`, which sees only the typed failure, is a narrower choice and not the same program; `Effect.onError` runs for an interruption as well
- **A `PubSub` ends with what made it (`house/require-pubsub-shutdown`)**
  - Effect documentation: `PubSub.shutdown`: interrupts suspended publishers and subscribers and finalizes active subscriptions; `PubSub.end` delivers a final message to them. No constructor takes a scope, so without either a stream over a subscription waits on after its layer is gone
  - Known gap: a release in another file than the constructor is not seen ([the accepted gaps](../../../packages/oxlint-config/docs/accepted-gaps.md))

Each measured call logs an event with its outcome and `durationMs` when it ends, next to its `Metric` update: one log line per finished call, written by the request that made it, so that a measurement is read wherever the logs are. What goes beyond the logs leaves through an exporter's layer, with an `ErrorReporter` beside it for defects, which sends what it holds as its scope closes; a long-lived process provides it at its composition root. For Sentry that layer is `layer` of the shared package `@microeinhundert/sentry` (its Tracer, Logger and `ErrorReporter`); for another OTLP backend, `OtlpTracer.layer` and `OtlpLogger.layer` (`effect/observability`). A project's own skill names its exemplar.

On Workers, the exporter's layer is built per request into the request's `Scope`, which flushes it when the request ends, never at global scope. Cloudflare's own tracing and OTLP export are configured on the Cloudflare account, so a host that owns the account and exposes a Worker's logs only, as ChatGPT Sites does, leaves the log lines as the one way out.

## SQL records

An application that keeps records in a SQL database reaches it through `effect/sql`, with one naming transform that the client of its tests shares. With D1, a Worker opens a `D1Client` per request and its tests an in-memory `SqliteClient`.

- **Rows that change together change in one atomic unit of the store**
  - Effect documentation: `SqlClient.withTransaction`; a store without transactions has a unit of its own, such as a batch
  - With D1, that unit is `batch`: `D1Client.make` supports no transactions (they die), and `batch` runs its statements as one atomic D1 batch
  - `house/no-sql-transaction`, on for every package's `src/**`, refuses `withTransaction` because of D1: a package whose store runs transactions turns it off in its lint configuration, with that reason
- **An atomic write to one row is one statement**
  - Effect documentation: `SqlClient` template statements; SQLite `ON CONFLICT … RETURNING`
- **Reads decode through the record's `Schema`**
  - Effect documentation: `SqlSchema.findAll`, `findOneOption`: encode the request, decode each row
- **A listing pages by keyset, newest first**
  - Effect documentation: `SqlSchema.findAll` with a `Schema.Option` request: the request is encoded before the query runs
- **Reading the schema status writes nothing**
  - Effect documentation: None in Effect: SQLite and D1 list their tables in `sqlite_master`
- **With D1, a client built under `Effect.scoped` stays usable afterwards**
  - Effect documentation: None: an implementation fact of `D1Client.make` (`@effect/sql-d1`, not installed in this repository and not rechecked on 4.2.2, _(unverified)_), which declares a scope but registers no finalizer

## v3 to v4 pitfalls

- **`Context.Tag`, `Context.GenericTag`, `Effect.Tag`, `Effect.Service`**
  - v4.2.2: `Context.Service<Self, Port>()(id)` or `Context.Service<Self>()(id, { make })`
- **`Effect.Service` `.Default`, `dependencies`**
  - v4.2.2: write `static readonly layer = Layer.effect(this, this.make)` + `Layer.provide`
- **`FiberRef`**
  - v4.2.2: `Context.Reference`, `References.*` (e.g. `References.MinimumLogLevel`)
- **`Either`, `Effect.either`**
  - v4.2.2: `Result`, `Effect.result`
- **`catchAll`, `catchAllCause`, `catchAllDefect`, `catchSome`**
  - v4.2.2: `catch`, `catchCause`, `catchDefect`, `catchFilter`
- **`Effect.fork`, `Effect.forkDaemon`**
  - v4.2.2: `Effect.forkChild`, `Effect.forkDetach`
- **`Effect.iterate`, `Effect.loop`**
  - v4.2.2: removed (a typed use reports TS2339, untyped code fails at run time); `Effect.whileLoop({ while, body, step })` (`step` is a synchronous callback receiving each result), `Effect.repeat(effect, { while: (value) => … })` or `{ until }` for a loop on the effect's own result, or a recursive function that returns `Effect.suspend(…)`
- **`Layer.scoped`**
  - v4.2.2: `Layer.effect` (scope is handled; `Layer.scoped` no longer exists)
- **`Runtime<R>`, `Runtime.runPromise(runtime)`**
  - v4.2.2: `ManagedRuntime.make(layer)`; `Runtime<R>` removed
- **`Schedule.intersect` / `union` / `andThen`**
  - v4.2.2: `Schedule.max([…])` (recurs while all do, the longest delay) / `Schedule.min([…])` (while any does, the shortest) / `Schedule.concat`
- **`@effect/platform` `HttpClient`, `@effect/rpc`**
  - v4.2.2: `effect/http`, `effect/rpc` (beta-era `effect/unstable/*` paths are gone)
- **`@effect/experimental/Reactivity`**
  - v4.2.2: `effect/reactivity` (`Reactivity`, `Atom`, `AtomRpc`)
- **`effect/TestClock`, `it.scoped`**
  - v4.2.2: `effect/testing` `TestClock`; `it.effect` already provides `Scope`
- **Schema `Literal('a','b')`, `Union(A, B)`**
  - v4.2.2: `Literals(['a','b'])`, `Union([A, B])`
- **Schema `filter`, `transform`, `parseJson`, `decodeUnknown`**
  - v4.2.2: `check(makeFilter(…))`, `decodeTo(…, SchemaTransformation…)`, `fromJsonString`, `decodeUnknownEffect`
- **`Schema.optionalWith({ default })`**
  - v4.2.2: `Schema.withDecodingDefault(Key)` / `withConstructorDefault`
- **`JSONSchema.make`**
  - v4.2.2: `Schema.toJsonSchemaDocument`

Also: nested `Effect.provide` now reuses layers built by an enclosing provide; use `Layer.fresh` or `Effect.provide(layer, { local: true })` to opt out.

Three points about `Option` and `Result`, checked against Effect 4.2.2 with a scratch type check under the repository's `exactOptionalPropertyTypes`:

- There is no `Option.forEach` (TS2339), and `Effect.forEach(option, f)` type-checks but iterates the `Option` itself, once, a `None` too (`house/no-option-iteration`). To run a side effect for a present value, write `Option.match(option, { onNone: Function.constVoid, onSome })` (`onNone: Function.constVoid`); in an effect, `Option.match` to `Effect.void`.
- `Match.orElse(Option.none)` infers `Option<unknown>` and fails TS2375 under `exactOptionalPropertyTypes`; `house/no-untyped-option-none-fallback` reports it. Write `Match.orElse(Option.none<T>)`.
- `Array.filterMap` takes a function that returns a `Result`, not an `Option` (`node_modules/effect/src/Array.ts`): keep a value with `Result.succeed(value)` and drop an element with `Result.failVoid`, as `Array.filterMap(entries, (entry) => { return isReady(entry) ? Result.succeed(entry.name) : Result.failVoid; })`.
  - A filter that keeps the element itself when a condition holds is `Filter.fromPredicate((entry) => condition)`, which fails with the element, and as the function of `Array.filterMap` it is `Array.filter` (`house/prefer-filter-from-predicate`).
  - To drop an element whose lookup is an `Option`, convert it with `Result.fromOption(option, Function.constVoid)`.
  - Or run the same pass as `Array.flatMap(entries, (entry) => { return Option.toArray(lookup(entry)); })`, which takes the `Option` as it is.
  - The same holds for the other helpers that take a `Filter` (`Array.partition`, `Record.filterMap`, `Stream.filterMap`, `Effect.filterMap`, …); `Record.filter` and `HashMap.filter` take a predicate.
  - An iterable that already holds `Result`s splits with `Array.separate(results)`, not `Array.partition(results, Function.identity)` (`house/prefer-array-separate`)
  - Every pair of two arrays is `Array.cartesianWith(first, second, combine)`, not an `Array.map` nested in an `Array.flatMap` (`house/prefer-array-cartesian`).
  - An `Option` returned there is a type error (TS2345, in every form checked: an inline arrow, `Option.some` point-free, data-last, a generic callback), whose text blames `exactOptionalPropertyTypes` and suggests adding `undefined`: the fix is the `Result` above, not the option.
  - At run time an `Option` is no `Result`, and where a cast or an `any` hides the type error no error is raised: a helper that keeps a value on `Result.isSuccess` (the `filterMap` of `Array`, `Chunk`, `Iterable`, `Record`, `HashMap`, `Trie`, `Option` and `Effect`, and `Stream.filterMap` through `Channel.filterMapArray`) drops every element (`Effect.filterMap([1, 2, 3], Option.some)` succeeds with `[]`), while one that drops on `Result.isFailure` (`Channel.filterMap`, `Effect.filterMapOrElse`, `Effect.filterMapOrFail`) keeps every element and passes `undefined` on as its value; `house/no-option-in-filter-map` reports such a filter before the type check runs, and also where none does.
  - `Filter.fromPredicateOption(lookup)` turns an `Option`-returning lookup into the `Filter`, and `Array.getSomes(Array.map(items, lookup))` keeps the `Some`s.
- `HashSet`, `HashMap` and the other Effect collections compare and hash their members by structure (`Equal.equals` walks an object's keys, `Hash.structure` hashes them; `node_modules/effect/src/HashSet.ts`, `Equal.ts`, `Hash.ts`), so never key one by a mutable or cyclic object: an ESTree node reaches its whole tree through `parent`, and each lookup then hashes the file. Key by an identity the object already has (a node's `start` offset within one file), or use a `WeakMap` where reference identity is the point.

More type traps of the same kind, each reproduced against Effect 4.2.2 with a scratch type check (a probe file type-checked against the installed typings with `npx tsc --ignoreConfig --strict --module nodenext --noEmit <file>` from a package folder; `npx tsgo` resolves nothing on npm, and the workspace's own binary is `effect-tsgo`):

- `Record.set(record, key, value)` and `pipe(record, Record.set(key, value))` return `Record<K | K1, A | B>` with `B` inferred from the value alone, so a literal widens a `Record<string, 'a' | 'b'>` to `Record<string, string>` (TS2322 where it is assigned back): give the value its type first (`const mode: Mode = 'a'`), or write the data-first call where the declared type of its result is the expected type (`const next: Record<string, Mode> = Record.set(record, 'k', 'a')`); a data-last call keeps the widening even with that annotation.
- There is no `Array.sum` (TS2339): sum numbers with `Number.sumAll(numbers)` (`BigDecimal.sumAll` for decimals).
- `String(n)` fails TS2349 ("This expression is not callable", the type being the `effect/String` module) in any module that imports Effect's `String`: write a template literal (`` `${n}` ``), or, for a value whose type is a primitive (a `PropertyKey`) and for a callback over such values, `String.String(key)`, the global constructor as the module exports it (`node_modules/effect/src/String.ts`). A callback is `String.String` itself (`house/prefer-constructor-callback`); the type-aware rules check what a template literal converts, never what `String.String` does.
  - An `unknown` value is no case for the constructor, bare or exported: it prints `[object Object]` for an object and throws for one without a prototype.
    - What foreign code threw goes into a failure's message through `thrownText(cause)` of `@microeinhundert/effect-kit` (an error's name and message, a text as it is, any other value through `Formatter.format`), and into its `cause` as it is.
    - Code that asks whether what was thrown is an error uses `thrownError(cause)` of the same package, which gives the error's name and message as plain texts. None is any other value, and an error that throws for its name or message or gives no text for one, so none does not say "no error". `Predicate.isError` throws for a revoked proxy, and a read of an error whose getter throws does too, so `house/no-predicate-is-error` reports it in `src/**`. A module that guards the look itself, that only its own package's code throws in, or that cannot import effect-kit is exempt in its package's `vite.config.ts`, with that reason.
    - `house/no-stringified-thrown-value` reports `String(cause)` in the handlers its tables name: the `catch` of `Effect.try`, `Effect.tryPromise` and `Result.try`, a handler of defects, and the handler of a function that reads a foreign stream, an async iterable, a parsed parameter (`mapTryCatch`) or a callback API (`Effect.effectify`).
    - Any other `unknown` is `Formatter.format(value)` for a message, which quotes a string, or `Inspectable.toStringUnknown(value)` for a diagnostic, which does not; the lines of a test console are `printedText(lines)` of `@microeinhundert/test-kit`.
      - `Inspectable.toStringUnknown(value)` spreads an object or a list over several lines, indented by 2 (`{ a: 1 }` prints as `{`, `  "a": 1` and `}`), which breaks a one-line message, a table cell or a heading. For one line write `Inspectable.toStringUnknown(value, 0)` or `Formatter.format(value)`, which both print `{"a":1}`. Only `Formatter.format` tells a `Map` or a `Set` by what it holds (`Map([[1,2]])`); the other prints `{}`.
  - `Inspectable.toStringUnknown` takes the whitespace of its JSON second, so `Array.map(lines, Inspectable.toStringUnknown)` would hand it the index: call it in a lambda (`house/no-variadic-callback`, which knows such functions of `effect`'s main modules by a table that a suite of `@microeinhundert/oxlint-config` compares with the installed declarations; one of a service, a subpath or another package it does not know).
  - `Number`, `Array`, `BigInt`, `Boolean` and `RegExp` export theirs the same way, statics included (`Number.Number.parseInt(digits, 16)`, ``String.String.raw`\|` ``, `new RegExp.RegExp(pattern, 'u')`), so `globalThis.String` is never needed and `house/no-global-this` reports it. As a type, the bare name still means the global beside such an import (`(text: string): RegExp => …`), which only the value shadows.
  - A global no import shadows is written by its name alone (`String(key)` where `String` is not imported, `Math.ceil(seconds)`), and the type of the platform's `fetch` is `(typeof FetchHttpClient.Fetch)['Service']`.
- A data-last `Array.sort(Order.mapInput(Order.Number, (item) => item.id))` infers `item` as `unknown` (TS18046), the order's lambda getting no element type from the pipe: annotate it (`(item: Item) => item.id`) or name the order before the pipe, so the elements a following `Array.mapAccum` receives keep their type. (`Array.sort(Order.Number)`, `Array.sortWith` and `Array.sortBy` into `Array.mapAccum` infer the element type without help.)

## SQL boolean columns

`Schema.BooleanFromBit` encodes `true`/`false` as `1`/`0` (`node_modules/effect/src/Schema.ts`); it is the encoding `Model.BooleanSqlite` uses. SQLite and D1 store no booleans, and whether a driver binds a JavaScript boolean depends on the runtime: `node:sqlite` of Node.js 26.0.0 refuses one, that of 26.13.1 binds it as 1 or 0. So a row is encoded through a column `Schema` before it reaches `sql.insert`, never bound as built: a column schema encodes every row (a boolean column through `Schema.BooleanFromBit`), and a test checks the encoded bits on any Node.js version.

## Serving requests

On any host:

- Code that also runs outside Node.js (what a browser loads, a library of no one platform) never imports `@effect/platform-node`; use `FetchHttpClient.layer`, `*.layerWebCrypto`, Web streams.
- Build long-lived handlers (`HttpRouter.toWebHandler`) once, at module scope, from layers that need nothing of a request.
- The runtime keeps no background fiber: work that reacts to an event runs in the request that causes it (the domain event log is written at publish), and none is left running after the response (the router's handler interrupts a request's fiber when the client aborts).
- Bound every wait on work other requests share with a request-local timeout (`HttpRouter.toWebHandler` Gotchas).
- A `Semaphore` limits the work of one process. Its permits are never taken and released by hand (`take`, `takeIfAvailable`, `release`, and the `releaseAll` effect): `withPermits` or `withPermitsIfAvailable` hold them for exactly one effect.
- A limit that several processes share (a permit, a rate slot) is taken through one fair permit line a project builds: its `withPermit` runs one effect and fails with the caller's busy failure when the wait runs out, and waiters take permits in arrival order, each checking on its own timer. A project's own skill describes the line it builds (tickets, ages, limits).
- `HttpServerRequest.schemaBodyForm` requires `FileSystem` and `Path`, since it writes the parts of a multipart form to files. Where the platform has neither, read a form with `request.multipartStream` (`Multipart`) or decode `FormData` with `Schema.fromFormData`.

### On Cloudflare Workers

- Worker code never imports `@effect/platform-node`, and has no `FileSystem` or `Path` for `HttpServerRequest.schemaBodyForm`.
- Layer construction must not need request-time I/O, and fibers started inside `fetch` capture that request's context (`HttpRouter.d.ts` Gotchas).
- Nothing runs between requests, so nothing that needs a timer there is used: `Logger.batched`, `LayerMap` idle TTL, periodic metric and trace exporters.
- An MCP server is request-scoped too (`McpServer.layerHttpRequestScoped`).
- A limit that requests share goes through the permit line within one isolate as well, instead of a new `Semaphore`, queue or lock (`house/no-semaphore-in-workers`, which a package that bundles into a Worker enables for `src/**`, reports `Semaphore.make` and `Semaphore.makeUnsafe`).
  - A request never waits to be woken by another request (`Semaphore.take`, `Deferred.await`, `Queue.take` on state shared across requests): the wake-up runs in the waking request's I/O context, and workerd drops it once that request has answered, so the waiter hangs until its timeout.

## Reference index

- [references/official-core.md](references/official-core.md): Effect, gen/fn, errors and reasons, services/layers, LayerMap, ManagedRuntime, Scope, concurrency, Schedule, Stream, time, Config/Redacted, observability.
- [references/official-schema.md](references/official-schema.md): Schema v4 structs, classes, tagged unions, brands, checks, transformations, JSON and form codecs, JSON Schema, TestSchema and property tests.
- [references/official-platform.md](references/official-platform.md): `effect/http`, `effect/rpc`, `effect/reactivity`, `effect/ai` MCP, `effect/crypto`, `effect/encoding`, testing utilities, serving requests on any host and on Workers.
- [references/primitive-map.md](references/primitive-map.md): where to look for an existing primitive before hand-writing one, by task: the modules of `effect`, its first-party subpaths, Effect UI and the Node.js platform, and the commands that search their source and guides.
- [references/community-patterns.md](references/community-patterns.md): production patterns from community codebases (service module shape, external resources as services, runtime lifetimes and bindings on Workers, testing, observability), translated to 4.2.2 names, each with a fit note.
- [references/community-sources.md](references/community-sources.md): annotated bibliography of the community guides and codebases, with versions and quality ratings.

Primary sources: `node_modules/effect/AGENTS.md`, `node_modules/effect/ai-docs/src/`, https://effect.website/docs/v4/, https://github.com/Effect-TS/effect/blob/main/MIGRATION.md, https://github.com/Effect-TS/effect/tree/main/migration.
