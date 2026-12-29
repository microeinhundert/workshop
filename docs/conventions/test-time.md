# Time and waiting in tests

- Virtual time with `TestClock.adjust` inside `it.effect`; coordination with `Deferred`, `Latch` or `Fiber.join`, never sleeps. `Effect.runPromise`/`runSync` appear only where a Promise or a synchronous callback is handed to a foreign API.
- Real I/O that must progress before a clock step is let through with `Duration.millis(20).pipe(Effect.sleep, TestClock.withLive)`, with the comment `house/no-live-clock-in-effect-tests` asks for (`realWork` of `sleeping-fiber.test.ts` in `@microeinhundert/test-kit`).
- A wait is on the state the test asserts. It keeps a bound when the claim is about promptness, below any timeout of the code under test that would end the wait by another route.
- Component tests wait for the page's observable outcome with `settled` (`@microeinhundert/test-kit/views`). An assertion that something did not happen first waits with `quiet`, and a state that lasts only a transition is recorded with `heldAtAnyMoment` from before it starts, since it can pass between two looks of `settled`. A browser suite uses `it.live`, since its page moves on real time.
