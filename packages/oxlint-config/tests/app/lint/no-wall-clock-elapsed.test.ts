import { noWallClockElapsed } from '#src/app/lint/no-wall-clock-elapsed.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a difference of two readings.
 */
const ERROR = {
  messageId: 'elapsed',
};

/**
 * The diagnostic of a schedule that measures how long it runs.
 */
const SCHEDULE_ERROR = {
  messageId: 'schedule',
};

ruleTester.run('house/no-wall-clock-elapsed', noWallClockElapsed, {
  invalid: [
    {
      code: 'Effect.gen(function* () { const started = yield* Clock.currentTimeMillis; yield* work; const ended = yield* Clock.currentTimeMillis; return ended - started; });',
      errors: [ERROR],
      name: 'two readings of the clock, each in a const',
    },
    {
      code: 'Effect.gen(function* () { const started = yield* Clock.currentTimeMillis; yield* work; return (yield* Clock.currentTimeMillis) - started; });',
      errors: [ERROR],
      name: 'the second reading in place',
    },
    {
      code: 'Effect.gen(function* () { const clock = yield* Clock.Clock; const started = clock.currentTimeNanosUnsafe(); work(); return clock.currentTimeNanosUnsafe() - started; });',
      errors: [ERROR],
      name: 'the unsafe readings of the clock service',
    },
    {
      code: 'const started = Date.now(); work(); const elapsed = Date.now() - started;',
      errors: [ERROR],
      name: "the language's own clock",
    },
    {
      code: 'Effect.gen(function* () { const started = yield* DateTime.now; yield* work; const ended = yield* DateTime.now; return DateTime.toEpochMillis(ended) - DateTime.toEpochMillis(started); });',
      errors: [ERROR],
      name: 'two dates as their milliseconds',
    },
    {
      code: 'Effect.gen(function* () { const started = yield* DateTime.now; yield* work; const ended = yield* DateTime.now; return DateTime.distance(started, ended); });',
      errors: [ERROR],
      name: 'the distance between two dates',
    },
    {
      code: 'const started = DateTime.nowUnsafe(); work(); const elapsed = DateTime.distance(started, DateTime.nowUnsafe());',
      errors: [ERROR],
      name: 'the distance between two unsafe dates',
    },
    {
      code: 'Effect.gen(function* () { const started = yield* Clock.currentTimeMillis; yield* work; return yield* Effect.map(Clock.currentTimeMillis, (now) => { return now - started; }); });',
      errors: [ERROR],
      name: 'the second reading as the parameter of a function mapped over it',
    },
    {
      code: 'const measured = Effect.flatMap(Clock.currentTimeMillis, (started) => { return Effect.andThen(work, Effect.map(Clock.currentTimeMillis, (now) => { return now - started; })); });',
      errors: [ERROR],
      name: 'both readings as parameters',
    },
    {
      code: 'const policy = Schedule.spaced(Duration.millis(50)).pipe(Schedule.upTo({ duration: Duration.seconds(10) }));',
      errors: [SCHEDULE_ERROR],
      name: 'a schedule ended after a duration',
    },
    {
      code: 'const policy = Schedule.upTo(Schedule.spaced(Duration.millis(50)), { duration: Duration.seconds(10), times: 5 });',
      errors: [SCHEDULE_ERROR],
      name: 'a schedule ended after a duration, given first, or after a count',
    },
    {
      code: 'const LIMITS = { duration: Duration.seconds(10) }; const policy = Schedule.forever.pipe(Schedule.upTo(LIMITS));',
      errors: [SCHEDULE_ERROR],
      name: 'the limits of a schedule in a const',
    },
    {
      code: 'const policy = Schedule.min([Schedule.spaced(Duration.millis(50)), Schedule.during(Duration.seconds(10))]);',
      errors: [SCHEDULE_ERROR],
      name: 'a schedule that lasts a duration',
    },
  ],
  valid: [
    {
      code: 'const policy = Schedule.spaced(Duration.millis(50)).pipe(Schedule.upTo({ times: 5 }));',
      name: 'a schedule ended after a count',
    },
    {
      code: 'const policy = Schedule.spaced(Duration.millis(50)).pipe(forAtMost(Duration.seconds(10)));',
      name: 'a schedule bounded on the monotonic clock',
    },
    {
      code: 'const Schedule = { during, upTo }; const policy = Schedule.upTo({ duration }); const other = Schedule.during(duration);',
      name: "a Schedule that is not Effect's",
    },
    {
      code: 'Effect.gen(function* () { const started = yield* Clock.monotonicTimeNanos; yield* work; return Duration.nanos((yield* Clock.monotonicTimeNanos) - started); });',
      name: 'two readings of the monotonic clock',
    },
    {
      code: 'const ageOf = Effect.fnUntraced(function* (modified) { const now = yield* Clock.currentTimeMillis; return now - modified; });',
      name: 'the age of a time that is no reading of the clock',
    },
    {
      code: 'Effect.gen(function* () { const now = yield* DateTime.now; return DateTime.distance(now, resetsAt); });',
      name: 'the distance to a date from elsewhere',
    },
    {
      code: 'Effect.gen(function* () { const now = yield* Clock.currentTimeMillis; return now + Duration.toMillis(limit); });',
      name: 'a reading moved forward',
    },
    {
      code: 'Effect.gen(function* () { const now = yield* Clock.currentTimeMillis; return now - Duration.toMillis(MAX_AGE); });',
      name: 'a reading moved back',
    },
    {
      code: 'Effect.gen(function* () { let last = yield* Clock.currentTimeMillis; last = parsed; return (yield* Clock.currentTimeMillis) - last; });',
      name: 'a binding that is assigned again',
    },
    {
      code: 'const agedBy = Effect.map(Clock.currentTimeMillis, (now) => { return Array.map(times, (time) => { return now - time; }); });',
      name: 'a parameter of a function mapped over something else',
    },
    {
      code: 'const DateTime = { now }; Effect.gen(function* () { const started = yield* DateTime.now; return DateTime.distance(started, yield* DateTime.now); });',
      name: "a DateTime that is not Effect's",
    },
  ],
});
