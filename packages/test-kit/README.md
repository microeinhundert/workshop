# @studio/test-kit

Test support that knows nothing of the Site, for every package's tests. The package carries the Turborepo tag `library` and has no `@studio/*` dependency, so any package can use it in its tests, `@studio/shared` included.

Modules are imported by path with their extension: `@studio/test-kit/<module>.ts`.

| Module                  | What it is                                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `scripted-operation.ts` | `scriptedOperation`, `answerNext`, `answerAlways`, `recordedCalls`, `forgetCalls`: a double of a port operation that records calls. |
| `fetch-stub.ts`         | `scriptedFetch` and the readers of the requests it received, provided as `FetchHttpClient.Fetch`.                                   |
| `http-client-stub.ts`   | `stubClient`: an `HttpClient` over a given `fetch`.                                                                                 |
| `recorded-console.ts`   | `recordedConsole`: a console that records the lines of the JSON logger by level.                                                    |
| `structured-logs.ts`    | `structuredLogs`: the logger layer that writes message and annotations to `TestConsole`.                                            |
| `metric-registry.ts`    | `withFreshMetrics`: runs a case with its own `Metric.MetricRegistry`.                                                               |
| `metrics.ts`            | `counted`, `countOf`: read counters by name and attributes.                                                                         |
| `png-images.ts`         | `png`: encodes test PNGs of a given size, color and alpha.                                                                          |
| `component-views.ts`    | `renderScoped`, `settled`, `quiet`, `interact`, `click`: render Remix components and wait for observable outcomes.                  |
| `wire.ts`               | `WireValue`, `encodeJson`, `decodeJson`: untyped wire values for protocol tests.                                                    |
| `unused-crypto.ts`      | `unusedCrypto`: `Aead` and `SecureRandom` services a test does not expect to be used.                                               |

A helper that knows the Site stays in `apps/site/tests/helpers/`; a double of a port another package owns lives in that package's `testing/` (the R2 bucket doubles in `@studio/shared/testing/`).

## Development

The package follows the code rules of `apps/site/CONVENTIONS.md`. Its modules live in `testing/`, which the lint preset treats as test code; `vite.config.ts` lifts `Map` for `testing/metric-registry.ts` (Effect's metric registry is a native `Map`) and `node:zlib` for `testing/png-images.ts` (synchronous deflate and CRC-32). The helpers are tested through the suites that use them.

```sh
npm run fmt          # format
npm run fmt:check    # format check
npm run lint         # house rules, the Effect language service and the type check
```
