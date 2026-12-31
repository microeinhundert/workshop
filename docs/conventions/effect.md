# Effect

## Writing effects

- Native constructs are permitted only where an external interface requires them: an entry point or a handle whose shape the platform defines, byte-level parsing, and a Promise a framework awaits (`runRoute` of `@microeinhundert/effect-router`). One single-purpose file then holds the construct, and the lint configuration of its package lifts only that construct for only that file, with the reason.
- Use cases announce state changes by setting a `SubscriptionRef` whose `changes` they expose (`stage-installer.ts`), never by logging them. A log entry's annotations carry ids, states and sizes. Unexpected failures are reported with `ErrorReporter.report`.
- Tooling that parses a child process's output decodes its standard output only, never the interleaved `all` stream.
- A static layer is `layerNoDeps` while it still requires other services, `layer` once it requires none. The composition root wires `layerNoDeps` layers together.

## Failures and defects

- Pure, fallible domain logic returns `Result`, lifted into an effect with `Effect.fromResult`.
- Every failure is a value of a tagged error class, in a module named `<concern>-failures.ts` (`house/failure-module-name`), built where a run fails. A defect is reserved for a programmer error: a foreign-API boundary that reports a crash, and a wiring invariant that correct composition cannot break, each stated in a comment where it is raised.
- A failure's `cause` stays on the server: every failure class declares it with `ServerOnlyCause` of `@microeinhundert/effect-kit`, which never encodes. Whatever a client must learn goes into `message` or a typed `reason`.
- A defect is reported before it is translated: a place that turns a foreign crash into a typed failure uses `Effect.catchDefect` and reports to `ErrorReporter` first (`reportCrash`).
  - A kit's command line provides no reporter. There the failure takes the defect along: its message names it with `causeProblem` and its `cause` holds it (`withLoadDeadline` of `@microeinhundert/kit-foundation`).

## Codecs

- Codecs are built once: `Schema.decode*`, `Schema.encode*`, `Schema.is` and the HTTP schema constructors (`HttpServerResponse.schemaJson` and the like) are called at module scope, or in a factory that runs once per schema (`house/no-inline-codec`). That holds for a step of a `pipe` and the function of an `Effect.flatMap` too.
  - `HttpServerRequest.schemaBodyFormJson(S)` builds its codec only when applied to a field, so the module-scope constant is `schemaBodyFormJson(S)('field')`.
- A codec is the typed form (`Schema.decodeEffect`, `decodeOption`, `encodeEffect` and their like) wherever the compiler takes its input. The `Unknown` form is for input whose type is wider than what the schema reads: an `unknown` or `any` value from outside, or a `Schema.Json` value read as one shape. The typed form reports a mistake where it is written, the `Unknown` form only when it runs.
  - To choose, write the typed form: where it compiles and the input is not `any`, it is the right one. The language service (TS377112) reports a needless `Unknown` in a direct call alone, not in a decoder bound to a constant, so review looks for those. `house/prefer-typed-json-decoder` reports them for JSON text.
  - A test that hands a codec wrong input on purpose takes the `Unknown` form.

## The runtime of an application that serves requests

- The runtime keeps no background fiber: work that reacts to an event runs in the request that causes it. A measured call writes a log line when it ends.
  - A fiber that serves a resource (the reader of a connection) is forked with `Effect.forkScoped` by the function that opens the resource, and a layer may call that function. `house/no-fork-in-layer` cannot tell that such a function forks nothing else: review does.

## Limits that requests share

- A wait on something other requests share is bounded by the waiting request. A limit across several processes is a fair permit line a project builds (permits, check interval, maximum wait and stale age; its `withPermit` fails with the caller's `busy` failure), since a `Semaphore`, a queue or a lock in memory limits one process only.
  - An application-level test that runs such requests at once runs them on the live clock; the line's own unit tests drive it with `TestClock`.

## The Effect audit

Every change that writes or changes Effect code, whoever wrote it, is reviewed by the `effect-auditor` before it is committed (a `worker`'s commit before it is pushed), and its findings that do not hold or hold partially are fixed in the same change. Also run it before relying on the playbook for a new pattern.

- **Scope.** Brief it with the diff as a file, since it has no shell, and the checkout that holds the changed files, never the package.
- **At most two rounds**: resume the same auditor for the second, on the fixes of the first alone.
- **Fix the kind, not the case.** Where a finding is one of a kind, change the design that lets the kind through, such as a list of what is allowed in place of a list of what is refused.
- **After the second round**, a finding that is wrong for code the workspace has is still fixed before the merge; one about a case no code reaches is filed as a [papercut](../agents/work-tracking.md#papercuts).
