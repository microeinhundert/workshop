# @microeinhundert/sentry

Sentry reporting built on Effect's own services, for Cloudflare Workers and Node.js. It covers the basics of the official SDK: error and message events, breadcrumbs, a scope, transactions, logs and trace propagation. Spans come from Effect's `Tracer`, logs from its `Logger` and unhandled errors from its `ErrorReporter`, so the program keeps using `Effect.withSpan`, `Effect.log…` and `Effect.withErrorReporting`. The package is private. Its runtime dependencies are `effect` and `@microeinhundert/effect-kit`, and it needs an `HttpClient`, so nothing in it is specific to one platform.

## Usage

Provide the layer at the program's edge, with an `HttpClient` under it. In a Worker, where I/O belongs to the request that started it, build it in each request's scope:

```ts
import { layerConfig } from '@microeinhundert/sentry';
import { Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';

const SentryLive = layerConfig({ enableLogs: true }).pipe(Layer.provide(FetchHttpClient.layer));
```

`layerConfig(options)` reads `SENTRY_DSN` (a redacted setting), `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`, `SENTRY_SAMPLE_RATE` and `SENTRY_TRACES_SAMPLE_RATE` from the `ConfigProvider`. Without `SENTRY_DSN` it installs nothing, and every capture does nothing and answers `none`. `layer({ dsn, … })` takes the DSN as a `Redacted` instead. An invalid DSN fails the layer with `InvalidSentryDsn`, which never carries the DSN itself.

Closing the layer sends the logs collected so far and waits up to `shutdownTimeout` (2 seconds unless given) for the envelopes in flight. In a Worker, close it before the response ends, or keep the flush alive with `ctx.waitUntil`.

### Sending only with someone's agreement

A program on someone's own machine sends nothing until they agree. `layerSwitch(options)` installs what `layer` installs and provides a `SentrySwitch`, which is off at first:

```ts
import { layerSwitch, SentrySwitch } from '@microeinhundert/sentry';
import { Effect } from 'effect';

const agree = Effect.flatMap(SentrySwitch, (sentrySwitch) => sentrySwitch.turnOn);
```

A client exists only while the switch is on. Until `turnOn`, no event, breadcrumb, log or span is kept, so none leaves with a later report, and a span begun before it becomes no transaction. `turnOff` throws away what is collected and stops the envelopes on their way. An invalid DSN fails the layer, not `turnOn`; `parseSentryDsn(dsn)` makes the same check earlier, such as while a program is built.

## Reference

### Options

`SentryOptions` names its fields as the official SDK's `init` does. Every callback answers an `Option`, and `none` drops what it was given. A callback that throws drops what it was given (a throwing `tracesSampler` samples the trace out) and is logged as `sentry_callback_threw`, annotated with the `callback` that threw, such as `before_send`, and never with what it was given.

| Option                                 | Default             | What it does                                                                                       |
| -------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------- |
| `dsn`                                  | required by `layer` | Where events go, as a `Redacted`.                                                                  |
| `environment`, `release`, `serverName` | none                | Set on every event, transaction and log.                                                           |
| `sampleRate`                           | `1`                 | The share of error and message events sent.                                                        |
| `tracesSampleRate`, `tracesSampler`    | `0`                 | The share of new traces sent as transactions; the sampler wins over the rate.                      |
| `tracePropagationTargets`              | every URL           | The URLs (a substring or a `RegExp`) that `withTracePropagation` adds trace headers to.            |
| `enableLogs`                           | `false`             | Sends every log as a Sentry log too, in batches of 100 or every 5 seconds.                         |
| `maxBreadcrumbs`                       | `100`               | How many breadcrumbs an event carries at most.                                                     |
| `beforeSend`, `beforeSendTransaction`  | keep                | Change or drop an event; `beforeSend` gets a `SentryEventHint` with the cause, error and severity. |
| `beforeBreadcrumb`, `beforeSendLog`    | keep                | Change or drop a breadcrumb or a log.                                                              |
| `scrub`                                | keep                | Replaces what may not leave the program in a text ([Privacy](#privacy)).                           |
| `shutdownTimeout`                      | 2 seconds           | How long closing the layer waits for the envelopes in flight.                                      |
| `sdk`                                  | this package        | The SDK name and version events carry.                                                             |
| `tags`                                 | none                | What the program says of itself: tags of every event and transaction, attributes of every log.     |

### Capturing

- `captureCause(cause)` sends the cause's first failure, or else its first defect, as an error event, with the errors that failure links to through `cause`. A cause that holds only interruptions sends nothing. A failure whose class sets `[ErrorReporter.severity]` is sent at that level (`Warn` becomes `warning`), any other at `error`.
- `captureException(value)` captures any value, the way the official SDK does.
- `captureMessage(message, level?)` sends a message event, at `info` unless a level is given.
- `captureEvent({ exception?, message?, level? })` sends an event built elsewhere, such as a failure a browser reported, with its exceptions and frames as given, at `error` unless it names a level. `stackFramesOf(stack)` reads the frames of a V8, Gecko or WebKit stack for it, the oldest first.
- Each of them answers `Option<SentryEventId>`: `none` when there is no client, or when sampling or `beforeSend` dropped the event.
- `flush(timeout)` sends the logs collected so far and waits for every envelope in flight. It answers whether all of them were sent in time.
- The layer's `ErrorReporter` sends what Effect reports on its own (an `Effect.withErrorReporting` failure, an unhandled fiber cause) as an unhandled error event, one for each error Effect reports, with that error alone and the whole cause in the hint.

### Scope and breadcrumbs

`withTags`, `withExtra`, `withContext`, `withUser`, `withLevel` and `withFingerprint` change the scope of the effect they wrap, and of the fibers it forks, and of nothing else. A user id is branded: build one with `SentryUserIdSchema.make(id)`.

`addBreadcrumb({ message, category?, level?, data?, timestamp? })` records a breadcrumb, stamped with the current time unless it carries one. The logger also records every log as a breadcrumb. `withIsolationScope(effect)` gives an effect breadcrumbs of its own, so wrap each request in it. Outside an isolation scope, breadcrumbs go to the client's shared buffer.

### Tracing

The layer replaces the program's `Tracer` with its own, and a root span that is sampled is sent as a transaction when it ends. That transaction carries every child span that ended before it, up to 1,000; one that ends later is dropped. A span's `sentry.op` attribute (`SENTRY_OP_ATTRIBUTE`) sets its `op`. Its exit sets its status: `ok`, `cancelled` for an interruption, or `internal_error`.

- `continueTrace(headers)(effect)` runs an effect in the trace that a request's `sentry-trace` and `baggage` headers carry in, and keeps the caller's sampling decision.
- `traceHeaders` answers those two headers for the current span, or `none` without a client or outside any span, so they can be sent on. Work under `Effect.withTracerEnabled(false)` counts to the span around it, here and for its events and logs.
- `withTracePropagation(client)` adds them to every request whose URL is one of the `tracePropagationTargets`.

### Privacy

`scrub(text)` is given every text of every envelope as the last step before it is sent, whatever wrote it: messages, exceptions, frames, breadcrumbs, span names, attributes and logs. It is given the keys too where the program names them (tags, extras, contexts, attributes and the data of breadcrumbs and spans). Two things pass by it: the words and ids Sentry reads an event by, such as its level, and what the options say of the program itself, `environment`, `release` and `tags`, so that somebody whose name is one of those words does not make a report unreadable. A callback that writes something else into one of those fields has it scrubbed. `scrub` has the last word after `beforeSend` and the other callbacks. An envelope whose `scrub` throws is dropped.

Unlike the official SDK's default, every event, transaction and log batch tells Sentry not to take the sender's IP address as the user's. A user has an address only where `withUser` gives one.

### Transport

Envelopes are posted in background fibers of the layer's scope, at most 64 at once; one more is dropped. The transport keeps the limits that Sentry names in `X-Sentry-Rate-Limits` and `Retry-After`, and drops the items of a limited category until each limit ends; a limit counts on the monotonic clock, so a time of day that is set meanwhile neither ends nor prolongs it. A send never fails its caller. A dropped send is logged as `sentry_envelope_dropped` with its reason, never with the envelope: `status_<code>` for a refused one, `send_failed` when it did not reach Sentry, `encode_failed` when it could not be encoded, `send_defect` for a defect while sending, `rate_limited` while a limit holds, and `queue_full` past 64 sends at once. The package's own logger does not send that log on.

## Limits

- `turnOff` cannot call back an envelope whose bytes the network already has: Sentry may still take a report that was being sent at that moment.
- Sentry sees the address a request comes from, as every server does. It is told not to keep it as the user's, but may still derive a city and a network's number from it. Only the project's own settings in Sentry stop that.

## Development

Contributor notes are in [`AGENTS.md`](AGENTS.md). Run the gates from this folder: `npm run typecheck`, `npm run lint`, `npm run test:coverage` (it fails below 90% of lines, branches or functions) and `npm run fmt:check`.
