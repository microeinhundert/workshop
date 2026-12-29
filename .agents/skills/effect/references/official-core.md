# Core: schedules, time, state, configuration and logs

What the installed guides leave out, read in the source of effect 4.2.2 or probed on it. The examples of each area are in `node_modules/effect/ai-docs/src/` (`01_effect`, `03_stream`, `06_schedule`, `07_datetime`, `08_observability`).

## Schedules

- `Effect.repeat(effect, schedule)` returns the schedule's output; `Effect.repeat(effect, { schedule, while })` returns the effect's last value.
- `Effect.repeat` runs at once and `Effect.schedule` waits first. `Effect.scheduleFrom(effect, initial, schedule)` steps with `initial`, so it sleeps before the first run as well; with `Schedule.passthrough` it ends with the last input.
- `Schedule.upTo({ duration })`, `Schedule.during` and the metadata's `now` and `elapsed` read the time of day, so a clock set forward ends them early and one set back late. End a schedule with `forAtMost(limit)` of effect-kit. Lint reports the first two, not a `Schedule.while` that reads `elapsed`.
- `Schedule.fixed` and `Schedule.windowed` take each delay from the time of day, so a clock set back stretches one delay to almost two; `Schedule.spaced` sleeps the interval itself.
- Polling to a deadline: check once, then `Effect.scheduleFrom(checkAgain, first, …)` over `Schedule.spaced(interval)` with a `Schedule.while` that compares `timeLeft(deadline)` with the interval. The effect asks `timeLeft` again, since a timer can wake after the deadline.
- Resilience of a call: a timeout per attempt, then the retry, then an overall timeout.

## Time

- Whether the monotonic clock advances while the machine is suspended depends on the runtime.
- `house/no-wall-clock-elapsed` sees neither a deadline computed as `now + limit` nor a reading kept in a field, a `Ref` or a parameter: write those on the monotonic clock too.
- A schedule's `now` is epoch milliseconds; compare it through `DateTime.makeUnsafe(now)`.

## Fibers and state

- In a layer, only the fiber of a resource is forked, by the function that opens the resource. A method of a service may use `forkChild`, `forkScoped`, or `forkIn` with the caller's scope or one it closes itself; with the layer's own scope or captured context the fiber lives as long as the runtime.
- `Effect.context()` captures everything the fiber has, its scope, parent span, annotations and loggers included, whatever its type argument says, and providing it hands all of that on. Pick at the capture with `Context.pick`; lint follows only the simplest forms.
- `Cache.make` takes one `timeToLive`; `Cache.makeWith` takes a function of the exit, which gives a failure a short or zero life. A cache keeps failures too, shares one lookup between concurrent callers, and forgets an interrupted one.
- A `PubSub` without subscribers drops what is published. Subscribe inside the scope first, then read with `Stream.fromSubscription`.

## Configuration

- An empty variable counts as absent, unless the provider is built with `{ preserveEmptyStrings: true }`. `Config.option` turns an absent key into `None`, while an invalid value still fails.
- `Config.schema(Schema.Redacted(Schema.String.check(…)), 'KEY')` reads a validated secret; the message of its failure names the path and the pattern, never the value.
- `ConfigProvider.ConfigProvider` is a reference, so a provider for one request goes into the request's context, not into a layer at module scope.

## Logs, metrics and reports

- `Logger.layer` replaces the default loggers, `tracerLogger` included. `Logger.batched` needs a timer fiber.
- `ErrorReporter.make`'s callback is synchronous and is called once per reason that is no interruption. Its `error` keeps the original message, which may carry user data. To log with the reporting fiber's loggers, run `Effect.runSyncWith(fiber.context)`.
- An error class tunes its report with symbol fields: `[ErrorReporter.ignore] = true` for an expected failure, `[ErrorReporter.severity]`, `[ErrorReporter.attributes]`.
- `Metric.MetricRegistry` is one registry per process.
- `Cause.hasInterruptsOnly` is false for an empty cause.
- `Effect.fn` captures stack traces, which costs CPU at startup; use `Effect.fnUntraced` for hot inner work.
