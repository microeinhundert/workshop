# sentry: agent instructions

Adds to the root `AGENTS.md`.

- **Layering**: Turborepo's boundaries tag the package `library`. It depends only on `effect` and `@microeinhundert/effect-kit`, and imports no Node.js module in `src/`, because it runs in Cloudflare Workers.
- **The entry**: `src/app/sentry.ts` is the entry that the `exports` map points `.` at. Each module goes in `src/shared/lib/<module>.ts` and holds one concern. A module's failure classes go in `sentry-failures.ts`. Export only what a program needs from the entry; the client's internals stay unexported.
- **Wire shapes**: events, envelopes, logs and transactions are encoded through the schemas in `sentry-event.ts`, `sentry-log.ts` and `sentry-envelope.ts`. When Sentry adds a field, add it to the schema there; never build JSON by hand. Ids are branded (`house/require-branded-ids`).
- **The official SDK as the reference**: option names, defaults and behaviour follow `@sentry/core`, as listed in the README. A difference from it is written in the README.
- **Privacy**: never log an envelope, a DSN or an event's content. The transport logs a dropped send with its reason only, and a send that died with the kind of its defect (an error's name), never its message. A log the package writes about itself is annotated `sentry.internal` by piping it through `markInternal` (`sentry-internal.ts`), so its own logger leaves that log out and cannot loop.
- **Tests**:
  - `tests/helpers/recording-sentry.ts` gives a stand-in Sentry: an `HttpClient` that records each envelope and answers with a status, rate-limit headers or a network failure, after a delay when a test needs a send still in flight. `layerOverSentry(options, client)` is the layer over it, for a test that builds and closes the layer itself.
  - `runWithSentry(effect, options, answer)` runs an effect under the layer, closes the layer, and returns the envelopes sent.
  - Failure classes for tests go in `tests/helpers/stand-in-failures.ts`.
  - The aspects of the entry are tested in `tests/app/sentry.<aspect>.test.ts`, and each module in `tests/shared/lib/<module>.test.ts`.
  - `npm run test:coverage` fails below 90% of lines, branches or functions.
