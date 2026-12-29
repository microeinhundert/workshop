---
name: effect
description: Playbook for writing, reviewing or refactoring code of any workspace that uses Effect 4.2.2 (effect, effect/http, effect/rpc, effect/reactivity, effect/ai, effect/crypto, effect/encoding, effect/sql, @effect/vitest).
---

# Effect 4 playbook

What this repository decided about Effect, and the traps it measured on the installed 4.2.2. Three sources hold the rest, and this file repeats none of them:

- **The library**: `node_modules/effect/AGENTS.md` indexes one annotated example per topic in `node_modules/effect/ai-docs/src/`. Read the example of the area you work in, and the "Gotchas" in the JSDoc of each export you have not used before.
- **Lint**: the `house` and `effecttsgo` rules refuse most wrong forms and name the right one; the reason stands in the rule's module, `packages/oxlint-config/src/app/lint/<rule>.ts`. Never route around one with an untyped or longer form.
- **[The Effect conventions](../../../docs/conventions/effect.md)**: failures and defects, where codecs are built, background fibers and shared limits.

Where sources disagree, the first of these wins: `node_modules/effect/dist/*.d.ts`, then the installed guides, then `effect.website/docs/v4` and Effect's `migration/*.md`. Anything written for Effect 3 or a 4.0 beta, your own memory included, is wrong until checked.

Check that an export is in `dist/*.d.ts` before you use it: `src/` and `dist/*.js` hold some the declarations lack. `Schema.UnknownFromJsonString` is one, and a call of it fails with TS2551 or leaves an `any` far away; write `Schema.fromJsonString(Schema.Unknown)`.

## References

Read the one that is due before the first edit it covers:

- **Before hand-writing a helper, a loop or a re-implementation**: [the primitive map](references/primitive-map.md), from the task to the module that may already do it.
- **A command line, a script, a build step or a child process**: [Node.js programs](references/node-programs.md).
- **A test of Effect code**: [Tests](references/testing.md).
- **A schema that is recursive, transforms, has defaults, reads text or is exported as JSON Schema**: [Schema](references/official-schema.md).
- **A schedule, a deadline, a cache, a `PubSub`, configuration, a logger or an error reporter**: [Core](references/official-core.md).
- **HTTP, RPC, MCP or the server's side of a request**: [Platform modules](references/official-platform.md).
- **A frontend on Effect UI**: the [`effect-ui`](../effect-ui/SKILL.md) skill.

## How the repository uses Effect

- **Services**: the id is the package name, the module path and the class name, `'@microeinhundert/<package>/features/<slice>/lib/<module>/<Class>'`. `effecttsgo/deterministic-keys` drops the class name where the file's name equals it ignoring case (`viewer.ts` for `Viewer`) and keeps it for a kebab-case file (`git-reads/GitReads`).
  - A service its own module implements passes `make` and infers its shape; a port, a request value or a pure service names its shape with an interface.
  - Ports live in `*/model/`, one per file, their adapters in `*/api/` and use cases in `features/*/lib/`.
  - A layer named for its adapter (`layerBrowser`) sits beside `layer`; a factory that takes the adapter's dependency as a thunk (`layerFrom(read)`) is the seam its tests script.
  - `make` reads only what cannot fail. What can fail is read in a method, where the command that runs it prints the failure with its fix.
- **Composition root**: an application provides its layers once. `Layer.provide` keeps a dependency private and `Layer.provideMerge` exposes it, so only what callers must reach is merged.
  - A long-lived server builds the application layer once and gives each request a `Context` with what is per request.
  - Tests replace a service by passing a layer to the application's factory, which merges it after the defaults: `Context.mergeAll` lets the later service of a key win.
  - Below the root, in a function, a test or a helper, pipe the effect through `provideBuilt(layer)` of `@microeinhundert/effect-kit`, or read one port with `Effect.map(Layer.build(layer), Context.get(Port))`.
  - `Effect.provide(layer)` is refused there: piped by `effecttsgo/strict-effect-provide`, bare by `house/no-bare-layer-provide`.
- **Errors**: one `Schema.TaggedError` class per failure, its `cause` declared with `ServerOnlyCause`. A failure that wraps several causes carries a tagged `reason` union, not one class per call site; recover from it with `Effect.catchReason(s)`.
  - A failure class's `make` is not bound: passed as a value it type-checks and throws "self is not a constructor". Pass `() => LicenceUnknown.make({ … })`.
  - Every `Effect.catch*` takes a function. An effect in its place is TS2345, and behind a cast it dies with "f is not a function" when it runs.
  - A failure that keeps an `HttpClientError` as its cause keeps the request too, with its credentials. Build every such failure through one function that reduces the cause to its reason's tag and message.
- **Swallowed failures**: `Effect.ignore`'s and `ignoreCause`'s `log` option would log the whole cause. Log an event with the failure's tag through `Effect.tapError`, then ignore or fall back.
  - A failure that is itself the answer (a lookup that finds nothing, an absent file, a cleanup after the outcome is settled) is dropped without a log. The log goes where a lost failure would change a decision; no rule can tell the two apart.
- **Pure domain logic** returns a `Result` and is named `require*`; effects lift it with `Effect.fromResult`.
- **Foreign promises**: `Effect.tryPromise`, passing on the `AbortSignal` it gives. A Promise whose rejection is a defect is `Effect.tryPromise({ catch: Cause.die, try })` followed by `Effect.catch(Effect.failCause)`; `catch: Cause.die` alone fails with the `Cause` as a value. Tests may use `Effect.promise`, but a rejection a test expects goes through `tryPromise`, so a crash cannot pass for it.
- **Foreign callbacks**: capture the services once (`const services = yield* Effect.context()`, narrowed with `Context.pick`) and run each callback with `Effect.runPromiseWith(services)`, or `Stream.toReadableStreamWith` for a stream. A bare `Effect.runPromise` loses the logger, the clock and the tracer.
  - A React hook has no fiber above it: it runs `Effect.runFork(effect, { signal })` with the signal of an `AbortController` its cleanup aborts, and a later run aborts the one it replaces.
  - A build tool's configuration provides the platform layer on each run (`Effect.provide(NodeServices.layer), Effect.runPromise`), since it has no place to dispose a runtime.
- **Observability**: a log's message is a snake_case event name with its facts as annotations. Each measured call logs one line with its outcome and `durationMs` as it ends, written by the request that made it.
  - Loggers and the log level are set at the composition root. For one effect: `Effect.provideService(References.MinimumLogLevel, 'Debug')`, `Effect.withLogger` to add a logger, or `provideBuilt(Logger.layer([…]))` to replace the set.
  - The minimum level applies to every logger of the effect, so a logger that leaves lines to another filters them in its own `Logger.make`.
  - Telemetry leaves through the layer of `@microeinhundert/sentry`, provided at the root.
- **Unsafe APIs**: `house/no-unsafe-effect-apis` reports each `*Unsafe` call. Its `allow` option takes a function (`Ref.getUnsafe`) or a method with a leading dot (`.currentTimeMillisUnsafe`), with a reason, for code Effect calls synchronously, such as the callbacks of a `Tracer` or a `Logger`. State the requests of a process share is a `Ref` inside a layer. Randomness comes from `SecureRandom`, the id of a reported defect included.
- **Static tables**: a table read by a key that is not a literal is a `LookupTable` of `@microeinhundert/effect-kit`, since `Record.get` infers its key type from the record and so refuses a `string` key.

## Which primitive

Where several fit, this repository takes:

- **A closed union** is branched to the end with `Match.exhaustive` or the union's `match`, its remaining members named (`Match.whenOr('auth', 'invalid', 'network', f)`), so that a new member fails the type check. `Match.orElse` is for open input (a string, a platform's union) or for a rest no pattern narrows to, with a comment. No rule sees types, so a review checks it.
  - `Array.isArray` without a type argument narrows to a mutable array, so a readonly one stays in the rest; `Array.isArray<Tree>(tree)` narrows to it.
- **A choice the code makes** is a `Schema.TaggedUnion`. It is a `Data.taggedEnum` only where the value is never encoded or a case holds a union of Schema classes, since a Schema constructor rebuilds such a member as the first class whose fields it satisfies.
  - An internal value in a field of a Schema class is a `Schema.TaggedUnion` all the same, so that the constructor checks it.
  - A `TaggedEnum` case without fields is `readonly Written: { readonly [Key in never]: never }`, the one form every type rule passes.
  - A union told apart by a stored or published field other than `_tag` is a `Schema.Union` piped through `Schema.toTaggedUnion('kind')`.
- **Decoding and encoding**: `decodeEffect` and `encodeEffect` where the input is typed as the codec's side, the `Unknown` forms only for wider values. The language service sees a direct call alone, so choose the typed form where a decoder is bound to a constant. An `encodeUnknown…` of a typed value hides a type error behind one at run time.
- **Elapsed time and deadlines**: the monotonic clock, through `Effect.timed`, and `deadlineAfter` with `timeLeft`, or `forAtMost` on a schedule, of effect-kit. `DateTime` is for what is stored or compared with a time from elsewhere.
- **Sizes**: `ByteSize`. `File.Info.size` is one already (a `bigint`): bound it, then convert, `ByteSize.toNumberUnsafe(ByteSize.min(info.size, MAX_ENTRY_SIZE))`. Browser code counts bytes as numbers instead, since `effect/ByteSize` adds about 1.3 KB gzipped to a bundle.
- **A resource taken after a wait (a lock)**: `Effect.acquireRelease` around the one attempt, with the retry and the timeout around the scoped resource (`buildLock` of `packages/bundle-freshness`). An acquire is uninterruptible, so a wait inside it could not be stopped.
- **Following state across polls**: `Stream.paginate(first, poll)`, with the `Effect.sleep` inside `poll`.
- **The first element an effect accepts**: `Effect.findFirstFilter` or `Effect.findFirst`. An `Effect.forEach` followed by `Array.findFirst` runs the elements after the match too, and a failure there fails the search.
- **An optional value in an effect**: `Effect.transposeOption(Option.map(found, f))`.
- **A service looked up for one call**: `Service.use((service) => service.op(x))`; under `Effect.fn('name')`, pass an arrow that returns it, so that the span stays.
- **A traced method of an adapter class** is a field, `readonly add = Effect.fn('SqlOrders.add')({ self: this }, function* (order) { … }, Effect.mapError(failure))`. The combinators after the body run inside the span as `(effect, ...args)`, so a mapped failure can name the call's input.
  - `perfectionist/sort-classes` puts a field after the fields it references and public before private, so an operation that needs a private field moves to a module-level function.

## Traps

Where a tool reports one of these at all, its message points elsewhere or comes late:

- **`yield*` of an `Option`** does not type-check in `Effect.gen`. Use `Effect.fromOption(option, () => failure)`; the failure function gets no argument, so one that wants a cause passes its own.
- **`Effect.interrupt` is no cancellation**: it fails the effect with an interrupt cause that a cause handler upstream recovers, so the code after it runs. Fork the work and `Fiber.interrupt` it from outside.
- **`Fiber.interrupt` returns `Effect<void>`**, not the exit; read that with `Fiber.await`.
- **`Effect.when(program, condition)`** takes an effect as its condition: lift a boolean with `Effect.succeed`. `Effect.if` does not exist.
- **`Effect.repeat(effect, { until })`** needs a concretely typed `until`; a bare `Function.identity` makes the error and the requirements `unknown`, so write `Function.identity<boolean>`.
- **An empty array literal** passed as a list of a type that carries services infers its requirements as `unknown`, and the type check reports a missing service `unknown` (TS377004) at the run, far from the literal. Pass a typed constant (`const NO_POLICIES: readonly Policy[] = []`) or the type argument.
- **`Array.filterMap` and every other helper that takes a `Filter`** want a `Result` (`Result.succeed` keeps, `Result.failVoid` drops), not an `Option`. The type error (TS2345) blames `exactOptionalPropertyTypes` and misleads. Behind a cast, most helpers drop every element and `Channel.filterMap`, `Effect.filterMapOrElse` and `Effect.filterMapOrFail` keep every one as `undefined`, without an error. For a lookup that returns an `Option`: `Filter.fromPredicateOption(lookup)`.
- **`Match.orElse(Option.none)`** infers `Option<unknown>` (TS2375); write `Option.none<T>`.
- **`Record.set`** widens the record's value type to that of the literal it sets. Type the value first, or write the data-first call where its result has a declared type; a data-last call widens even then.
- **A data-last `Array.sort(Order.mapInput(Order.Number, (item) => item.id))`** infers `item` as `unknown`; annotate it.
- **`HashSet` and `HashMap` hash their members by structure.** A mutable or cyclic object as a key, such as an ESTree node with its `parent`, hashes the whole tree on each lookup. Key by an identity (its `start` offset), or use a `WeakMap`.
- **An Effect module shadows the global of its name**: `String(n)` is TS2349 where `String` is imported. Write a template literal, or `String.String(key)`; `Number`, `Array`, `BigInt`, `Boolean` and `RegExp` export theirs the same way.
- **An `unknown` value as text**: `thrownText` (or `causeProblem`) of effect-kit for what foreign code threw, `Formatter.format(value)` for a message, `Inspectable.toStringUnknown(value, 0)` for one line of a diagnostic. Without the `0` an object spreads over several lines, and a `Map` prints as `{}`.
- **Guards narrow differently from the operator they replace**: `Predicate.isObjectOrArray` gives a record of unknowns where `typeof x === 'object'` keeps the declared type, and `Predicate.hasProperty(x, 'key')` gives an `unknown` key where `'key' in x` keeps the union members that declare it. `Predicate.isPromise` only asks for `then` and `catch`.
- **Spreading a `Schema.Class` instance** is refused; take its fields with `Struct.pick(instance, Struct.keys(Class.fields))`.
- **`Effect.provide(layer)` in a request's handler** shares the layers the router was built with; `{ local: true }` or `Layer.fresh` builds anew.

## Lint-clean forms

Written this way first, new code passes without a round per rule:

- A branch on a tag, a field or a string is a `Match` with constant results as `Function.constant(x)`: `Match.value(kind).pipe(Match.when('file', Function.constant(1)), Match.orElse(Function.constant(0)))`. A boolean has two cases, so it is an `if` with an early return. `Match.discriminator('type')` needs a union of object types, not one interface with a literal-union field.
- `Effect.forEach`, `Effect.all`, `Effect.filter` and their like name their `concurrency`, 1 included. A predicate without an effect belongs in `Array.filter`.
- An optional property is added only where the value is present: `if (Option.isNone(label)) { return base; } return { ...base, label: label.value };`.
- A returned condition of three or more operands is named predicates joined with `pipe(first, Predicate.and(second), Predicate.and(third))`. The narrowing survives only where both sides are refinements.
- A function handed to a browser page (`page.evaluate`) travels as source text and may name no import, `Predicate` included.

## What replaces a refused form

Where a rule refuses the form Effect itself documents, this repository writes:

- **Report a defect before translating it**: `Effect.ignoreCause` and `catchCause` are refused (`house/no-catch-cause`). A best-effort effect drops its failures with `Effect.ignore`, then its defects with `Effect.catchDefect((defect) => Effect.logWarning('<event>').pipe(Effect.annotateLogs('problem', causeProblem(defect))))`, or logs them with `Effect.tapDefect` before `Effect.catchDefect(Function.constant(Effect.void))`. Unlike `ignoreCause`, this lets an interruption through.
- **A process with a time limit** goes through `runBoundedProcess`, not `Effect.timeout` around `runProcess`. The timeout would stop the child as well; the choice gives every caller one closed outcome.
- **A shared `PubSub`** is acquired with its release, `Effect.acquireRelease(PubSub.unbounded<A>(), PubSub.shutdown)`: no constructor takes a scope, so a stream over a subscription would wait on after its layer is gone.
- **The request's scope** is left to the web handler. One that calls `scopeTransferToStream` itself leaves the scope open on a `HEAD`, whose body never starts.

## v3 to v4 pitfalls

Names a 3.x or beta habit reaches for, and what 4.2.2 has:

- `Context.Tag`, `Effect.Tag`, `Effect.Service`, `ServiceMap.Service` → `Context.Service`, with its layer written out (no `.Default`).
- `FiberRef`, `Effect.locally` → `Context.Reference`, `References.*` with `Effect.provideService`.
- `Either`, `Effect.either` → `Result`, `Effect.result`.
- `catchAll`, `catchAllCause`, `catchAllDefect`, `catchSome` → `catch`, `catchCause`, `catchDefect`, `catchFilter`. None but the cause and defect forms recovers where the cause holds a defect, nor do `retry`, `result` and `option`.
- `Effect.fork`, `forkDaemon` → `forkChild`, `forkDetach`.
- `Effect.iterate`, `Effect.loop` → `Effect.whileLoop`, `Effect.repeat` with `while` or `until`, or recursion through `Effect.suspend`.
- `Schedule.intersect`, `union`, `andThen` → `Schedule.max([…])` (while all recur, the longest delay), `Schedule.min([…])` (while any does, the shortest), `Schedule.concat`.
- `Option.forEach` does not exist, and `Effect.forEach(option, f)` iterates the `Option` object itself; use `Option.match`.
- Cause trees, `Cause.failures` → the flat `cause.reasons`.
- Schema: `Literal('a', 'b')` → `Literals(['a', 'b'])`; `Union(A, B)` → `Union([A, B])`; `filter` → `check(makeFilter(…))`; `transform` → `decodeTo`; `parseJson` → `fromJsonString`; `optionalWith` → `optionalKey` or `withDecodingDefaultKey`; `TaggedErrorClass` → `TaggedError`; `Defect` → `Defect()`; `*FromSelf` drops its suffix; `JSONSchema.make` → `toJsonSchemaDocument`.
