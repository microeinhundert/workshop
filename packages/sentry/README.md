# @microeinhundert/sentry

Sentry reporting built on Effect's own services, for any runtime that gives it an `HttpClient`, such as Node.js. It covers the basics of the official SDK: error and message events, breadcrumbs, a scope, transactions, logs and trace propagation. Spans come from Effect's `Tracer`, logs from its `Logger` and unhandled errors from its `ErrorReporter`, so the program keeps using `Effect.withSpan`, `Effect.log…` and `Effect.withErrorReporting`. The package is private. Its runtime dependencies are `effect` and `@microeinhundert/effect-kit`.

## Usage

Provide the layer at the program's edge, with an `HttpClient` under it:

```ts
import { layerConfig } from '@microeinhundert/sentry';
import { Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';

const SentryLive = layerConfig({ enableLogs: true }).pipe(Layer.provide(FetchHttpClient.layer));
```

`layerConfig(options)` reads `SENTRY_DSN` (a redacted setting), `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`, `SENTRY_SAMPLE_RATE` and `SENTRY_TRACES_SAMPLE_RATE` from the `ConfigProvider`. Without `SENTRY_DSN` it installs nothing, and every capture does nothing and answers `none`. `layer({ dsn, … })` takes the DSN as a `Redacted` instead. An invalid DSN fails the layer with `InvalidSentryDsn`, which never carries the DSN itself.

Closing the layer sends the logs collected so far and waits up to `shutdownTimeout` (2 seconds unless given) for the envelopes in flight.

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

Sampling of traces and sending of logs are off until `tracesSampleRate` or `tracesSampler`, and `enableLogs`, turn them on.

### Capturing

- A capture answers `Option<SentryEventId>`: `none` when there is no client, or when sampling or `beforeSend` dropped the event. A cause that holds only interruptions sends nothing.
- A failure whose class sets `[ErrorReporter.severity]` is sent at that level, any other at `error`. What Effect reports on its own (`Effect.withErrorReporting`, an unhandled fiber cause) is sent as an unhandled error event.
- `captureEvent` sends an event built elsewhere, such as a failure a browser reported; `stackFramesOf(stack)` reads the frames of a V8, Gecko or WebKit stack for it.
- The scope functions (`withTags`, `withUser` and the like) change the scope of the effect they wrap and of the fibers it forks, and of nothing else. Breadcrumbs are the client's, shared, outside `withIsolationScope(effect)`: wrap each request in it.
- The layer replaces the program's `Tracer`. A sampled root span is sent as a transaction when it ends, with every child span that ended before it, up to 1,000; one that ends later is dropped.
- `continueTrace(headers)(effect)` runs an effect in the trace a request carries in, and `withTracePropagation(client)` sends the trace on to the `tracePropagationTargets`, every URL unless given.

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
