# @microeinhundert/sentry

This package reports to Sentry with Effect's own services. It runs on any runtime that provides an `HttpClient`, such as Node.js. It covers the basic functions of the official SDK: error and message events, breadcrumbs, a scope, transactions, logs and trace propagation. The package is private. Its runtime dependencies are `effect` and `@microeinhundert/effect-kit`.

Spans come from Effect's `Tracer`, logs from its `Logger`, and unhandled errors from its `ErrorReporter`. Thus the program continues to use `Effect.withSpan`, `Effect.log…` and `Effect.withErrorReporting`.

## Usage

Provide the layer at the edge of the program, with an `HttpClient` below it:

```ts
import { layerConfig } from '@microeinhundert/sentry';
import { Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';

const SentryLive = layerConfig({ enableLogs: true }).pipe(Layer.provide(FetchHttpClient.layer));
```

`layerConfig(options)` reads these settings from the `ConfigProvider`: `SENTRY_DSN` (redacted), `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`, `SENTRY_SAMPLE_RATE` and `SENTRY_TRACES_SAMPLE_RATE`. To give the DSN as a `Redacted` instead, use `layer({ dsn, … })`.

- Without `SENTRY_DSN`, the layer installs nothing. Every capture then does nothing and answers `none`.
- An invalid DSN fails the layer with `InvalidSentryDsn`. The failure never contains the DSN.
- When the layer closes, it sends the collected logs. It waits for the envelopes that are on their way, at most `shutdownTimeout` (2 seconds by default).

### Sending only with someone's agreement

A program on the machine of a person must send nothing until that person agrees. `layerSwitch(options)` installs what `layer` installs, and provides a `SentrySwitch`. The switch is off at the start:

```ts
import { layerSwitch, SentrySwitch } from '@microeinhundert/sentry';
import { Effect } from 'effect';

const agree = Effect.flatMap(SentrySwitch, (sentrySwitch) => sentrySwitch.turnOn);
```

- **Before `turnOn`**, the package keeps no event, breadcrumb, log or span. Thus a later report contains none of them. A span that began before `turnOn` becomes no transaction.
- **`turnOff`** deletes what is collected and stops the envelopes that are on their way.
- **An invalid DSN** fails the layer, not `turnOn`. To check a DSN earlier, such as during a build, use `parseSentryDsn(dsn)`.

## Reference

### Options

`SentryOptions` uses the field names of the official SDK's `init`. Every callback answers an `Option`. `none` drops what the callback got.

If a callback throws, the package also drops what it got. A `tracesSampler` that throws leaves the trace out. The log line is `sentry_callback_threw`, with the name of the `callback`, such as `before_send`. It does not contain what the callback got.

Two functions are off by default. `tracesSampleRate` or `tracesSampler` turns on traces. `enableLogs` turns on logs.

### Capturing

- **Result.** A capture answers `Option<SentryEventId>`. It is `none` if there is no client, or if sampling or `beforeSend` dropped the event. A cause that contains only interruptions sends nothing.
- **Severity.** A failure whose class sets `[ErrorReporter.severity]` is sent at that level. Any other failure is sent at `error`. What Effect reports itself (`Effect.withErrorReporting`, an unhandled fiber cause) is sent as an unhandled error event.
- **Events from another place.** `captureEvent` sends an event that you built, such as a failure that a browser reported. `stackFramesOf(stack)` reads the frames of a V8, Gecko or WebKit stack for it.
- **Scope.** The scope functions (`withTags`, `withUser` and others) change only the scope of the effect that they wrap and of the fibers that it forks.
- **Breadcrumbs.** All effects share the breadcrumbs of the client, except inside `withIsolationScope(effect)`. Wrap each request in it.
- **Transactions.** The layer replaces the `Tracer` of the program. When a sampled root span ends, it is sent as a transaction. The transaction contains the child spans that ended before it, at most 1,000. A child span that ends later is dropped.
- **Traces between programs.** `continueTrace(headers)(effect)` runs an effect in the trace of an incoming request. `withTracePropagation(client)` sends the trace to the `tracePropagationTargets`. The default is every URL.

### Privacy

`scrub(text)` gets every text of every envelope as the last step before it is sent, after `beforeSend` and the other callbacks. This includes messages, exceptions, frames, breadcrumbs, span names, attributes and logs. It also gets the keys that the program names: those of tags, extras, contexts, attributes, and the data of breadcrumbs and spans. If `scrub` throws, the envelope is dropped.

`scrub` does not get two things:

- the words and ids that Sentry needs to read an event, such as its level;
- what the options say about the program: `environment`, `release` and `tags`.

Otherwise a person whose name is one of those words makes a report unreadable. If a callback writes another value into one of these fields, `scrub` gets that value.

Every event, transaction and log batch tells Sentry not to use the IP address of the sender as the address of the user. The default of the official SDK is different. A user has an address only if `withUser` gives one.

### Transport

The package sends envelopes in background fibers of the layer's scope, at most 64 at a time. It drops one more. A send never fails its caller.

The transport obeys the limits that Sentry gives in `X-Sentry-Rate-Limits` and `Retry-After`. It drops the items of a limited category until the limit ends. The limits use the monotonic clock, so a change to the time of day does not affect them.

A dropped send is logged as `sentry_envelope_dropped` with its reason, never with the envelope. The logger of the package does not send this log to Sentry.

| Reason          | Cause                               |
| --------------- | ----------------------------------- |
| `status_<code>` | Sentry refused the envelope.        |
| `send_failed`   | The envelope did not reach Sentry.  |
| `encode_failed` | The envelope could not be encoded.  |
| `send_defect`   | A defect occurred during the send.  |
| `rate_limited`  | A limit of Sentry was active.       |
| `queue_full`    | 64 sends were already on their way. |

## Limits

- `turnOff` cannot stop an envelope that the network already has. Sentry can still receive a report that was sent at that moment.
- Sentry sees the address that a request comes from, as every server does. The package tells Sentry not to keep it as the address of the user. Sentry can still derive a city and a network number from it. Only the settings of the project in Sentry prevent that.

## Development

`npm run test:coverage` fails below 90% of lines, branches or functions. Contributors read [`AGENTS.md`](AGENTS.md).
