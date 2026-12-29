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

## The runtime of an application that serves requests

- The runtime keeps no background fiber: work that reacts to an event runs in the request that causes it. A measured call writes a log line when it ends.
  - A fiber that serves a resource (the reader of a connection) is forked with `Effect.forkScoped` by the function that opens the resource, and a layer may call that function. `house/no-fork-in-layer` cannot tell that such a function forks nothing else: review does.

## Limits that requests share

- A wait on something other requests share is bounded by the waiting request. A limit across several processes is a fair permit line a project builds (permits, check interval, maximum wait and stale age; its `withPermit` fails with the caller's `busy` failure), since a `Semaphore`, a queue or a lock in memory limits one process only.
  - An application-level test that runs such requests at once runs them on the live clock; the line's own unit tests drive it with `TestClock`.
