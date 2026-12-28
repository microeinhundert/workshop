# Effect core (4.2.2), from official sources

All names verified against `node_modules/effect` 4.2.2 runtime exports unless marked _(unverified)_. Imports are from `effect` unless stated.

## Effect basics

Sources: `node_modules/effect/AGENTS.md`, `ai-docs/src/01_effect/01_basics/*`, https://effect.website/docs/v4/getting-started/using-generators

- `Effect.gen(function* () { … })`: inline sequential code; `yield*` unwraps effects, `Result`, `Option`-returning effects and yieldable errors.
- `Effect.fn('Name')(function* (…) { … }, ...combinators)`: reusable function with a tracing span named `Name` and better stack traces. Name it `Service.operation`.
- `Effect.fnUntraced(function* …)`: same without span or stack capture; use in hot paths and small helpers.
- `Effect.fn.Return<A, E, R>`: annotate a generator's return type.
- Never `.pipe` the result of `Effect.fn`; pass combinators as extra arguments. Never write `(x) => Effect.gen(…)` wrappers.
- Constructors: `Effect.succeed`, `Effect.sync` (side effect that must not throw), `Effect.try({ try, catch })`, `Effect.tryPromise({ try: (signal) => …, catch })`, `Effect.promise` (cannot reject), `Effect.callback` (callback APIs; return a finalizer), `Effect.fromNullishOr`, `Effect.fromOption`, `Effect.fromResult`, `Effect.suspend`, `Effect.void`.
- Combining: `Effect.all` (struct/tuple, `{ concurrency }`), `Effect.forEach(items, f, { concurrency })`, `Effect.andThen`, `Effect.tap`, `Effect.as`, `Effect.asVoid`, `Effect.when`, `Effect.whileLoop`.
- Running (edges only): `Effect.runPromise(effect, { signal })`, `Effect.runPromiseExit`, `Effect.runSync`, `Effect.runFork`, `Effect.runCallback`.

```ts
const decodePayload = Schema.decodeEffect(Schema.fromJsonString(Payload));

export const parsePayload = Effect.fn('parsePayload')((input: string) => {
  return decodePayload(input).pipe(
    Effect.mapError((issue) => {
      return new InvalidPayload({ message: issue.message });
    }),
  );
});
```

## Errors

Sources: `ai-docs/src/01_effect/04_errors/*`, https://effect.website/docs/v4/error-management/expected-errors, https://github.com/Effect-TS/effect/blob/main/migration/error-handling.md

- Define: `class X extends Schema.TaggedError<X>()('X', { field: Schema.String }) {}` (schema-backed, serialisable, yieldable). `Schema.Error<X>('X')({ … })` is the untagged schema-backed variant. `Data.TaggedError('X')<{ … }>` is the non-schema form (what effect.website shows).
- Wrap unknown causes in a `cause` field. In the repository a failure spreads `FAILURE_FIELDS`, whose `cause` never encodes; `house/no-encoded-failure-cause` bans a `Schema.Defect()` cause, which would send the wrapped error's name and message to the client. It also reports a string or template-literal `cause` in `X.make({…})` or `new X({…})`; pass the error itself. A `catch` of `Effect.try`, `Effect.tryPromise` or `Result.try` whose failure holds no `cause` is reported by `house/no-discarded-failure-cause`, also where its message tells what was thrown.
- Raise: `return yield* new X({ … })` inside generators; `Effect.fail(new X(…))` in combinator code.
- Recover:
  - `Effect.catchTag('X', f)`, `Effect.catchTag(['X', 'Y'], f)`, `Effect.catchTags({ X: f, Y: g })`
  - `Effect.catch(f)`: every typed error (v3 `catchAll`)
  - `Effect.catchIf`, `Effect.catchFilter`, `Effect.catchCause`, `Effect.catchDefect`, `Effect.catchEager`
  - `Effect.mapError`, `Effect.tapError`, `Effect.tapErrorTag`, `Effect.orElseSucceed`, `Effect.ignore`, `Effect.orDie`
  - To values: `Effect.result` (→ `Result`), `Effect.exit` (→ `Exit`), `Effect.option`, `Effect.flip`
- Reasons: one error with a tagged `reason` union instead of many top-level errors.

```ts
export class AiError extends Schema.TaggedError<AiError>()('AiError', {
  reason: Schema.Union([RateLimitError, QuotaExceededError]),
}) {}

const handled = callModel.pipe(
  Effect.catchReason('AiError', 'RateLimitError', (reason) => {
    return Effect.succeed(reason.retryAfter);
  }),
);
// also: Effect.catchReasons('AiError', { … }), Effect.unwrapReason('AiError')
```

- `Cause`: `Cause.pretty`, `Cause.squash`, `Cause.hasFails`, `Cause.hasDies`, `Cause.findError`; built-ins `Cause.NoSuchElementError`, `Cause.TimeoutError`, `Cause.IllegalArgumentError`.
- `Exit`: `Exit.match`, `Exit.isSuccess`, `Exit.getSuccess`.
- `Result` (pure): `Result.gen`, `Result.succeed`, `Result.fail`, `Result.fromNullishOr`, `Result.fromOption`, `Result.try`, `Result.map`, `Result.mapError`, `Result.flatMap`, `Result.match`, `Result.isFailure`, `Result.all`.

## Services and layers

Sources: `ai-docs/src/01_effect/03_services/*`, https://effect.website/docs/v4/requirements-management/services, https://github.com/Effect-TS/effect/blob/main/migration/services.md, `node_modules/effect/dist/Context.d.ts`

- Key: `class X extends Context.Service<X, Shape>()('App/X') {}`. The string id is the runtime identity; keep it unique (`package/path/Name`).
- Optional `make`: `Context.Service<X, Shape>()('App/X', { make })` exposes `X.make`; still write the layer yourself.
- Helpers on the key: `X.of(impl)`, `X.use((x) => effect)`, `X.useSync((x) => value)`, `X.context(impl)`, `X.key`. Access with `yield* X`.
- Shape type: `(typeof X)['Service']`. `Context.Service<X>()('App/X', { make })` infers the shape from `make` (an effect or a function returning one) and exposes `X.make` (the house pattern for services a module implements; ports name an interface).
- With default: `const Flag = Context.Reference<boolean>('App/Flag', { defaultValue: () => false })`.
- Layer naming: `layer` primary; variants `layerTest`, `layerNoDeps`, `layerConfig` (v3 `Default`/`Live` are gone).
- Constructors: `Layer.succeed(X, impl)`, `Layer.sync`, `Layer.effect(X, effect)` (scoped resources allowed; `Layer.scoped` removed), `Layer.effectDiscard` (side effects / background fibers), `Layer.unwrap(effectOfLayer)` (choose a layer from config), `Layer.mock`.
- Composition: `Layer.provide(dep)` hides `dep`; `Layer.provideMerge(dep)` also exposes it; `Layer.merge`, `Layer.mergeAll`; `Layer.fresh` forces a rebuild; `Layer.orDie`, `Layer.catchTag`, `Layer.withSpan`.
- Memoization: layers are memoized by reference within one build; nested `Effect.provide` reuses enclosing layers in v4. Opt out with `Effect.provide(layer, { local: true })` or `Layer.fresh`.
- Provide once at the edge: `Effect.provide(layer)`, `Effect.provideService(X, impl)`, `Effect.provideServiceEffect`.

```ts
export class Mailer extends Context.Service<Mailer>()('App/Mailer', { make }) {
  static readonly layerNoDeps = Layer.effect(this, this.make);

  static readonly layer = Mailer.layerNoDeps.pipe(Layer.provide(Smtp.layer));
}
```

### LayerMap

Source: `ai-docs/src/01_effect/05_resources/30_layer-map.ts`

- `class Pools extends LayerMap.Service<Pools>()('App/Pools', { lookup: (key: string) => userLayer(key), idleTimeToLive: Duration.minutes(1) }) {}`; or `layers: { … }` for a static set.
- Use: `effect.pipe(Effect.provide(Pools.get(key)))`, `Pools.invalidate(key)`, and provide `Pools.layer` once.
- Use `LayerMap` only for resources that are expensive to build and valid across requests. Per-user repositories are neither: they are plain objects over what the request holds, such as its configured key (on Workers, its bucket binding too), so caching them per user would keep request-derived values in the process's state. `idleTimeToLive` eviction relies on a sleeping fiber (a timer), which on Workers does not run between requests.
- Also: `LayerMap.make`, `LayerMap.fromRecord`.

### ManagedRuntime

Sources: `ai-docs/src/04_integration/10_managed-runtime.ts`, https://effect.website/docs/v4/runtime

- `const runtime = ManagedRuntime.make(AppLayer, { memoMap })`; `runtime.runPromise(effect)`, `runtime.runFork`, `runtime.dispose()`.
- Share layers across runtimes with `Layer.makeMemoMapUnsafe()`.
- Use when foreign code (HTTP handlers, callbacks) must run many effects against one built layer. `Runtime<R>` from v3 is removed.

## Resources and Scope

Sources: `ai-docs/src/01_effect/05_resources/*`, https://effect.website/docs/v4/resource-management/scope

- `Effect.acquireRelease(acquire, release)` registers a finalizer in the current `Scope`; inside `Layer.effect` the layer's scope owns it.
- `Effect.acquireUseRelease(acquire, use, release)`: bracket without a surrounding scope.
- `Effect.scoped(effect)` closes the scope when the effect ends; `Effect.addFinalizer`, `Effect.ensuring`, `Effect.onExit`, `Effect.onInterrupt`, `Effect.onError`.
- `Scope.make`, `Scope.close`, `Scope.fork`, `Scope.addFinalizer` for manual control.
- Reference-counted/cached resources: `RcMap.make`, `RcRef`, `ScopedCache`, `Cache.make`, `Effect.cached`, `Effect.cachedWithTTL`.

## Concurrency

Sources: https://effect.website/docs/v4/concurrency/fibers (and `deferred`, `queue`, `pubsub`, `semaphore`, `latch`), https://github.com/Effect-TS/effect/blob/main/migration/forking.md, `ai-docs/src/01_effect/07_pubsub/10_pubsub.ts`

- Fork: `Effect.forkChild` (v3 `fork`), `Effect.forkScoped` (lives as long as the scope; an application forks a fiber only for a detached cancel, which owns no state and ends when storage settles the cancel or the request ends, and `house/no-fork-in-layer` rejects one in a layer's body, though not the fiber of a resource, which the function that opens the resource forks), `Effect.forkDetach` (v3 `forkDaemon`), `Effect.forkIn(scope)`. Options: `{ startImmediately, uninterruptible }`.
- Fiber: `Fiber.join`, `Fiber.await`, `Fiber.interrupt`, `Fiber.joinAll`, `Fiber.interruptAll`.
- Fiber groups: `FiberSet.make`, `FiberSet.run`, `FiberMap`, `FiberHandle`.
- Racing/timeouts: `Effect.race`, `Effect.raceAll`, `Effect.timeout(duration)` (fails with `Cause.TimeoutError`), `Effect.timeoutOption`, `Effect.timeoutOrElse({ duration, orElse })`.
- `Deferred.make<A, E>()`, `Deferred.succeed`, `Deferred.fail`, `Deferred.await`.
- `Semaphore.make(n)`, `Semaphore.withPermits(sem, n)(effect)`, `Semaphore.withPermit`.
- `Latch.make()`, `Latch.open`, `Latch.await`, `Latch.whenOpen`.
- `Queue.bounded<A>(n)`, `Queue.unbounded`, `Queue.sliding`, `Queue.dropping`, `Queue.offer`, `Queue.take`, `Queue.takeAll`, `Queue.shutdown`, `Queue.offerUnsafe` (inside callbacks).
- `PubSub.bounded<A>({ capacity, replay })`, `PubSub.unbounded<A>()`, `PubSub.publish`, `PubSub.publishAll`, `PubSub.subscribe` (scoped), `PubSub.takeAll(subscription)` (suspends until a message arrives), `PubSub.takeUpTo(subscription, n)` (answers at once, with an empty array when nothing was published: the read for a test), `PubSub.shutdown`, which the definition that makes a `PubSub` calls as its release, `Effect.acquireRelease(PubSub.unbounded<A>(), PubSub.shutdown)` (`house/require-pubsub-shutdown`); expose as `Stream.fromPubSub(pubsub)`. A `PubSub` without subscribers drops published values (no replay configured).
- Subscribers: subscribe inside a scope (`yield* PubSub.subscribe(pubsub)`) so nothing published afterwards is missed, then read with `Stream.fromSubscription(subscription)`. An application starts no subscriber with its runtime: `HttpRouter.toWebHandler`'s Gotchas prefer request-local work over an indefinite background fiber, so a bus logs each event inside `publish`, in the publishing request. On Workers, a subscriber that must outlive a request would need `Scheduler.MixedScheduler('sync')` and no timers or I/O objects of its own.
- State: `Ref`, `SynchronizedRef`, `SubscriptionRef`; transactional `TxRef`, `TxQueue`, … (`Effect.tx`).
- Batching: `class GetUser extends Request.Class<{ id: number }, User, UserNotFound, never> {}`, `RequestResolver.make(fn)` + `RequestResolver.setDelay`, `RequestResolver.withCache`, `RequestResolver.withSpan`, then `Effect.request(new GetUser({ id }), resolver)`.
- When batching does not pay: a resolver only reduces I/O when the backend has a multi-key read or when identical requests run concurrently in one batch window, and `withCache` turns repeated sequential reads into a cache that serves pre-write snapshots to read-modify-write code guarded by ETags. Without either, keep plain reads. With R2 (verified), keep them, since it has no multi-get; it does have a multi-key _delete_ (`bucket.delete(keys)`, up to 1000), which fits a listed page.
- `Cache.make({ capacity, lookup, timeToLive? })`: effectful constructor; `timeToLive` is one `Duration.Input` there, and `Cache.makeWith(lookup, { capacity, timeToLive: (exit, key) => … })` takes the function form that gives a failure a short or zero lifetime. `Cache.get` moves a hit to the end (least-recently-used eviction past `capacity`), shares one in-flight lookup between concurrent callers of a key, and caches failures too. An interrupted lookup is not cached: the next read of the key looks it up again. Good for per-operation memo tables.
- Bridging Promise callbacks of a foreign library (verified): capture `const services = yield* Effect.context()` once and run each callback with `Effect.runPromiseWith(services)(effect)`; it keeps the caller's scheduler, clock, tracer and references instead of starting a bare default runtime (`Effect.runPromise`). Tests are exempt (`tests/**` turns off `house/no-detached-effect-run`): a stub's callback whose effect needs no services, such as completing a `Deferred`, runs with `Effect.runPromise`, which is `runPromiseWith` over an empty context.

## Schedule

Sources: `ai-docs/src/06_schedule/10_schedules.ts`, https://effect.website/docs/v4/scheduling/using-schedules

- Building blocks: `Schedule.exponential(Duration.millis(250))`, `Schedule.spaced`, `Schedule.fixed`, `Schedule.fibonacci`, `Schedule.recurs(n)`, `Schedule.cron`, `Schedule.forever`, `Schedule.once`.
  - `Schedule.fixed` and `Schedule.windowed` take each delay from the time of day (`now` and `elapsed` of the metadata, read in the 4.2.2 source), so a clock set back stretches one delay to almost two intervals; no code of the workspace uses either. Where a set clock must not move the delay, use `Schedule.spaced`, which sleeps the interval itself.
- Combine: `Schedule.max([a, b])` (recurs while all of them do, with the longest delay; v3 `intersect`), `Schedule.min([a, b])` (recurs while any of them does, with the shortest delay; v3 `union`), `Schedule.concat`.
- Modify: `Schedule.jittered`, `Schedule.upTo({ times })`, `Schedule.while(({ input }) => …)`, `Schedule.setInputType<E>()`, `Schedule.tap`, `Schedule.addDelay`, `Schedule.modifyDelay`.
- Use: `Effect.retry(schedule)`, `Effect.retry(($) => $(Schedule.spaced(Duration.seconds(1))).pipe(Schedule.while(…)))` for input inference, `Effect.repeat`, `Effect.schedule`, `Stream.fromEffectSchedule`.
  - A loop with a pause before each run is `Effect.schedule(effect, Schedule.spaced(duration))` (`Effect.repeat` runs once at once), never `Effect.forever` over `Effect.delay` (`house/no-forever-over-delay`); where it has to give `never`, `Effect.andThen(Effect.never)` follows it.
- Semantics read in the 4.2.2 source: `Effect.repeat(effect, schedule)` returns the _schedule's_ output, while `Effect.repeat(effect, { schedule, while })` returns the effect's last value. `Effect.scheduleFrom(effect, initial, schedule)` steps the schedule with `initial` first, so it sleeps before the first run; with `Schedule.passthrough` it ends with the last input. Schedule metadata `now` comes from the `Clock` service (`currentTimeMillisUnsafe`), so a custom or test clock drives it. `Schedule.upTo({ duration })`/`during` measure elapsed time from the first step and do not account for the upcoming delay.
  - They and the metadata's `now` and `elapsed` read the time of day, so a clock that is set forward ends them early and one that is set back late. A schedule is ended after a duration with `forAtMost(limit)` of `@microeinhundert/effect-kit`, on the monotonic clock from the start of each run ([Time](#time-clock-datetime-duration)); `house/no-wall-clock-elapsed` reports `Schedule.upTo({ duration })` and `Schedule.during`, and does not see a `Schedule.while` that reads `elapsed` or `now`.
- Deadline-bounded polling: first check, then `Effect.scheduleFrom(checkAgain, first, Schedule.spaced(interval).pipe(Schedule.setInputType<State>(), Schedule.passthrough, Schedule.while(({ input }) => Effect.map(timeLeft(deadline), (left) => isPending(input) && Duration.isGreaterThan(left, interval)))))`, with `deadline` of `deadlineAfter(limit)`. The repeated effect still asks `timeLeft`, because a timer can wake after the deadline.

```ts
const RETRY_POLICY = Schedule.exponential(Duration.millis(250)).pipe(
  Schedule.jittered,
  Schedule.upTo({ times: 5 }),
  Schedule.setInputType<ProviderError>(),
  Schedule.while(({ input }) => {
    return input.retryable;
  }),
);
```

## Stream

Sources: `ai-docs/src/03_stream/*`, https://effect.website/docs/v4/stream/introduction

- Cursor listings (verified): `Stream.paginate(firstOptions, (options) => Effect.map(listPage(options), (page) => [keysOf(page), nextOptions(options, page)] as const))` where `nextOptions` returns `Option` of the next request; pages are requested only as the stream is pulled. A prefix is deleted with `Stream.grouped(pageSize)` + `Stream.runForEach(deleteBatch)`.
- Bounded body reads (verified): `Stream.mapAccumEffect(() => 0, (size, chunk) => check(size + chunk.byteLength) → [newSize, [chunk]])` then `Stream.mkUint8Array`; a failing check ends the stream and cancels the transport.
- Create: `Stream.make`, `Stream.succeed`, `Stream.fromIterable`, `Stream.fromEffect`, `Stream.fromEffectSchedule`, `Stream.paginate(cursor, f)`, `Stream.fromAsyncIterable(iterable, onError)`, `Stream.fromReadableStream`, `Stream.fromQueue`, `Stream.fromPubSub`, `Stream.callback(Effect.fn(function* (queue) { … }))`, `Stream.unwrap`.
- Transform: `Stream.map`, `Stream.mapEffect(f, { concurrency })`, `Stream.flatMap(f, { concurrency })`, `Stream.filter`, `Stream.take`, `Stream.takeWhile`, `Stream.drop`, `Stream.tap`, `Stream.groupedWithin`, `Stream.debounce`, `Stream.merge`, `Stream.retry`, `Stream.timeout`, `Stream.catchTag`, `Stream.mapError`.
- Text/bytes: `Stream.decodeText`, `Stream.encodeText`, `Stream.splitLines`; framed formats via `Stream.pipeThroughChannel(Ndjson.decodeSchemaString(S)())` (`effect/encoding`).
- Consume: `Stream.runCollect`, `Stream.runDrain`, `Stream.runForEach`, `Stream.runFold`, `Stream.runFoldEffect`, `Stream.runHead`, `Stream.runLast`, `Stream.run(Sink.sum)`; `Stream.toReadableStream` for Web responses.
- Sharing: `Stream.broadcast`, `Stream.share`, `Stream.toPubSub`.

## Time: Clock, DateTime, Duration

Sources: `ai-docs/src/07_datetime/*`, https://effect.website/docs/v4/data-types/datetime

- Now: `DateTime.now` (effect, Clock-backed, `TestClock`-controllable), `DateTime.nowInCurrentZone`, `Clock.currentTimeMillis`. Avoid `DateTime.nowUnsafe` in application code.
- Which clock: elapsed time and a deadline within one process are measured on the monotonic clock, which only goes forward: `Effect.timed(effect)`, `Duration.nanos(now - startedAt)` of two `Clock.monotonicTimeNanos` readings, and `deadlineAfter(limit)` with `timeLeft(deadline)` of `@microeinhundert/effect-kit` for work whose one limit covers several steps, and its `forAtMost(limit)` for a schedule. The time of day (`Clock.currentTimeMillis`, `DateTime.now`) is set forward and back while a program runs; read it for what is compared with a time from elsewhere (a file's modification time, a header, a stored timestamp) or read by another process, since a monotonic reading means nothing outside the process and the clock that took it.
  - Whether the monotonic clock advances while the machine is suspended depends on the runtime (`Clock.monotonicTimeNanos`, Gotchas).
  - `house/no-wall-clock-elapsed` reports the difference of two readings of the time of day, and a schedule that ends after a duration by it. It does not see a deadline (`now + limit`), nor a reading kept in a field, a `Ref` or a parameter (but one of a function mapped over the reading): write those on the monotonic clock too.
  - `TestClock.adjust` moves both clocks together, and so does `TestClock.setTime` forward; `setTime` to an earlier time moves the time of day alone, which is how a test sets the clock back between two readings. A sleep that is pending then wakes late, since `TestClock` keeps it by the time of day, where a real one does not: test a wait with a clock of the test's own whose `sleep` is the live clock's.
- Parse: `DateTime.make(input)` → `Option`; `DateTime.makeUnsafe` throws; in schemas use `Schema.DateTimeUtcFromString`.
- Arithmetic/format: `DateTime.add({ hours: 2 })`, `DateTime.subtract`, `DateTime.distance`, `DateTime.isPast`, `DateTime.formatIso`, `DateTime.formatUtc`, `DateTime.toEpochMillis`.
- Zones: `DateTime.setZoneNamed` (`Option`), `DateTime.layerCurrentZoneNamed('Europe/Berlin')`, `DateTime.makeZonedUnsafe`.
- `Duration.Input` also accepts strings like `'5 seconds'`, but the repository writes every span with a constructor (`house/no-duration-string`): `Duration.seconds`, `Duration.toMillis`, `Duration.format`, `Duration.isGreaterThan`.
- `Effect.sleep(duration)`, `Effect.delay`, `Effect.timed`.

## Config and Redacted

Sources: `ai-docs/src/01_effect/03_services/20_layer-unwrap.ts`, https://effect.website/docs/v4/configuration, https://effect.website/docs/v4/data-types/redacted, `dist/ConfigProvider.d.ts`

- Read: `yield* Config.String('KEY')`, `Config.Int`, `Config.Boolean`, `Config.URL`, `Config.Duration`, `Config.Literals([...])`, `Config.Redacted('SECRET')`, `Config.schema(S, 'KEY')`; modifiers `Config.withDefault`, `Config.option`, `Config.nested`, `Config.all`.
- Fails with `Config.ConfigError`; read config inside `Layer.effect`/`Layer.unwrap`, not in domain code.
- Sources: default `ConfigProvider.fromEnv`, which reads the process's environment; `ConfigProvider.fromEnvRecord(record)` for an environment given as a record of strings.
  - On Workers, use `ConfigProvider.fromUnknown(env)`, since `env` also holds binding objects. `ConfigProvider.ConfigProvider` is a `Context.Reference`, so a per-request provider goes into the request context (`Context.add(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(env))`) and every `Config` yielded in that request resolves against it; do not install a request's env with a module-scope `ConfigProvider.layer`.
- `Config.schema(Schema.Redacted(Schema.String.check(Schema.isPattern(re))), 'KEY')` reads a validated secret, and the message of its `ConfigError` names the path and the expected pattern, never the value. `Config.option` turns an absent key into `None`, while a present invalid value still fails. An empty string counts as absent, unless the provider is built with `{ preserveEmptyStrings: true }`.
- `Config<A>` is an `Effect<A, ConfigError>` with no requirements; map the `ConfigError` into the domain's typed configuration error at the composition root.
- `Redacted.make(value)`, `Redacted.value(secret)` only where the secret leaves Effect or must be checked (a trim or length rule), returning a new `Redacted`; logs print `<redacted>`. In schemas: `Schema.Redacted(S)` / `Schema.RedactedFromValue`.

## Observability

Sources: `ai-docs/src/08_observability/*`, https://effect.website/docs/v4/observability/logging (`metrics`, `tracing`), `dist/ErrorReporter.d.ts`

- Logs: `Effect.log`, `Effect.logDebug`, `Effect.logInfo`, `Effect.logWarning`, `Effect.logError`; context via `Effect.annotateLogs({ … })`, `Effect.withLogSpan('name')`.
- Loggers: `Logger.layer([Logger.consoleJson])`, `Logger.consolePretty`, `Logger.consoleStructured`, `Logger.batched(format, { window, flush })`, `Logger.make`; level via `Layer.succeed(References.MinimumLogLevel, 'Warn')`. An application whose logs a log store indexes, such as Workers Logs, logs through `Logger.layer([Logger.withLeveledConsole(Logger.formatJson)])`: one JSON line `{ message, level, timestamp, annotations, spans, fiberId }` (plus `cause` as `Cause.pretty` when the entry carries a cause) on `console.info`/`warn`/`error` by level. `Logger.batched` needs a timer fiber; avoid on Workers. `Logger.layer` replaces the default loggers, including `tracerLogger`.
- Tests: `Logger.withConsoleLog(Logger.map(Logger.formatStructured, f))` + `TestConsole.layer`, read with `TestConsole.logLines`.
- Spans: `Effect.fn('Name')` creates them; `Effect.withSpan('name', { attributes })`, `Effect.annotateCurrentSpan({ … })`, `Effect.annotateSpans`, `Layer.withSpan`. Export with `OtlpTracer.layer`, `OtlpLogger.layer` + `OtlpSerialization.layerJson` + `FetchHttpClient.layer` (`effect/observability`).
- Metrics: `Metric.counter('name', { description, incremental: true })`, `Metric.gauge`, `Metric.histogram`, `Metric.timer`, `Metric.frequency`, `Metric.summary`; record with `Metric.update(metric, value)`, `Effect.trackDuration(timer)`, `Effect.track(metric, mapExit)`, `Effect.trackErrors`/`trackDefects`/`trackSuccesses`; tag with `Metric.withAttributes(metric, { key: 'value' })`. Read with `Metric.value(metric)` or `Metric.snapshot` (`{ id, type, attributes, state }`); the registry is the `Metric.MetricRegistry` reference (a `Map`), global per process. A periodic exporter needs a background timer, so none runs on Workers, where the registry is per isolate.
- Outcome labels: `Exit.isSuccess(exit)`, `Cause.hasInterruptsOnly(exit.cause)` (false for an empty cause) inside `Effect.onExit`.
- Error reporting: `ErrorReporter.make(({ cause, error, fiber, severity, attributes, timestamp }) => …)` is called once per non-interrupt reason, deduplicated by cause and error object; `error` is a prettified `Error` keeping the original `name` (and message: do not log it if messages may carry user data). The callback is synchronous; to log with the reporting fiber's loggers and annotations use `Effect.runSyncWith(fiber.context)(Effect.logError(…))` (a foreign-callback boundary, so keep it out of kernel/application modules). `HttpEffect` reports unhandled route causes to the same reporters. Otherwise: provide `ErrorReporter.layer([reporter])`, wrap programs with `Effect.withErrorReporting`; report manually with `ErrorReporter.report(cause)`. Tune per error class with symbol fields: `readonly [ErrorReporter.ignore] = true` (expected failures such as 404s), `[ErrorReporter.severity]`, `[ErrorReporter.attributes]`. All `ErrorReporter` APIs are tagged `@stability unstable`.
- Console: `Console.log` etc. as an effect (testable with `TestConsole`).

## Matching and data

Sources: https://effect.website/docs/v4/code-style/pattern-matching, `dist/Match.d.ts`

- `Match.value(x).pipe(Match.tag('A', f), Match.tag('B', g), Match.exhaustive)`; `Match.type<T>()`, `Match.tags({ … })`, `Match.tagsExhaustive({ … })`, `Match.when`, `Match.orElse`.
- Collections: `Array`, `Record`, `Struct`, `HashMap`, `HashSet`, `MutableHashMap`, `Order`, `Equivalence`, `Equal.equals`; guards in `Predicate`.
