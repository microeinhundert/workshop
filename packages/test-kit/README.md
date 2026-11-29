# @studio/test-kit

Test support that knows nothing of the Site, for every package's tests: scripted operations, fetch and HTTP client stubs, a recording console, metric and log helpers, image fixtures, helpers that wait for a rendered view's outcome, a host for Effect UI views and accessibility checks. It has no runtime `@studio/*` dependency (only the shared configurations as devDependencies), so any `app`, `library` or `tooling` package can use it in its tests; Turborepo's boundaries keep `config` packages from depending on it. The package carries the Turborepo tag `library`.

## Modules

Modules sit in the one source layout (`docs/adr/0007-one-source-layout.md`) and are imported by path with their extension: `@studio/test-kit/<slice path>/<module>.ts`, for example `@studio/test-kit/features/logs/lib/recorded-console.ts`. Four slices each hold a concept in `lib/`: `features/images/` (encoded image fixtures), `features/views/` (hosts and waits for rendered Effect UI views), `features/http/` (`fetch` and HTTP client stubs) and `features/logs/` (logs, console, metrics); `shared/lib/` holds the rest.

| Module                                   | What it is                                                                                                                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/lib/scripted-operation.ts`       | `scriptedOperation`, `answerNext`, `answerAlways`, `recordedCalls`, `forgetCalls`: a double of a port operation that records calls.                                                    |
| `features/http/lib/fetch-stub.ts`        | `scriptedFetch` and `respondWith` (scripted `fetch` doubles that record calls) and the readers `createRequests`, `firstRequest`, `bodyText`.                                           |
| `features/http/lib/http-client-stub.ts`  | `stubClient`: an `HttpClient` that sends through a given `fetch`, provided as `FetchHttpClient.Fetch`.                                                                                 |
| `features/logs/lib/recorded-console.ts`  | `recordedConsole`: a console that records the lines of the JSON logger by level.                                                                                                       |
| `features/logs/lib/structured-logs.ts`   | `structuredLogs`: the logger layer that writes message and annotations to `TestConsole`.                                                                                               |
| `features/logs/lib/metric-registry.ts`   | `freshMetricRegistry`, `withFreshMetrics`: runs a case with its own `Metric.MetricRegistry`.                                                                                           |
| `features/logs/lib/metrics.ts`           | `counted`, `countOf`: read counters by name and attributes.                                                                                                                            |
| `features/images/lib/png-images.ts`      | `png`: encodes test PNGs of a given size, color or noise, alpha and ICC profile.                                                                                                       |
| `features/images/lib/heic-images.ts`     | `heic`: a 512×384 HEIC photo of one flat gray, encoded by macOS `sips`.                                                                                                                |
| `features/images/lib/gif-images.ts`      | `gif`: a 512×384 single-frame GIF of one flat gray, encoded by macOS `sips`.                                                                                                           |
| `features/images/lib/gif-animation.ts`   | `animatedGif`: a single-frame GIF made a two-frame animation by repeating its first frame.                                                                                             |
| `features/images/lib/jpeg2000-images.ts` | `jpeg2000`: a 512×384 JPEG 2000 (JP2) of one flat gray, encoded by macOS `sips`.                                                                                                       |
| `features/images/lib/ico-images.ts`      | `ico`: a 256×256 ICO of one flat gray, encoded by macOS `sips`.                                                                                                                        |
| `features/images/lib/jpeg-segments.ts`   | `withJpegSegments`, `jpegSegments`, `exifOrientation`, `multiPictureIndex`, `iccSegments`, `XMP_WITH_GPS`, `IPTC_RECORD`: add and read JPEG marker segments.                           |
| `features/images/lib/icc-profiles.ts`    | `iccProfile`: a valid ICC v2 RGB display profile of a given gamma, optionally padded past one JPEG APP2 segment.                                                                       |
| `features/images/lib/big-endian.ts`      | `uint16`, `uint32`, `int32`: big-endian integer bytes for the image fixtures.                                                                                                          |
| `features/views/lib/component-views.ts`  | `settled`, `quiet`: wait, on real time, until a rendered view shows an outcome, or give an event that must not happen a bounded time to show itself.                                   |
| `features/views/lib/rendered-view.ts`    | `renderedView`: server-renders a stateless Effect UI view in a host that holds nothing and hydrates it, succeeding with the element holding it.                                        |
| `features/views/lib/scene-mounts.ts`     | `assertNoMount`: asserts that a scene's `expectMount` finds no mount of its own component that is a given one, failing on several matches or any other error.                          |
| `features/views/lib/kit-dialogs.ts`      | `startedDialog`: the Model of an open dialog of Effect UI kit past its starting style, decoded with the kit's `Dialog.model`, for a Scene to pass `givenChild(Dialog, …)`.             |
| `features/views/lib/server-markup.ts`    | `placedServerMarkup`: places a server render's markup in the test document for the scope, unhydrated, for an open popover or modal dialog happy-dom cannot hydrate.                    |
| `features/views/lib/accessibility.ts`    | `accessibilityViolations`: every axe-core rule an element breaks in the test document, as `<rule>: <selector>` (`color-contrast` and `region` left out, which happy-dom cannot judge). |
| `features/views/lib/html-captures.ts`    | `capturesOf`: the first capture group of every match of a pattern in a rendered page.                                                                                                  |
| `shared/lib/first-of.ts`                 | `firstOf`: the first item of a list as an effect that fails when the list is empty.                                                                                                    |
| `shared/lib/temporary-files.ts`          | `temporaryDirectory`, `writeFiles`, `readJson`: a scoped temporary directory holding fixture files, and the JSON a file of it holds.                                                   |
| `shared/lib/wire.ts`                     | `WireValue`, `encodeJson`, `decodeJson`: untyped wire values for protocol tests.                                                                                                       |
| `shared/lib/unused-crypto.ts`            | `unusedCrypto`: real Web Crypto `Aead` and `SecureRandom` services for a test that never reaches encryption.                                                                           |

A helper that knows the Site stays in `apps/site/tests/helpers/`, the R2 bucket doubles among them.

## Development

The package follows the code rules of `apps/site/CONVENTIONS.md`. Its modules live in `src/`, like every package's source, and `vite.config.ts` applies the preset's test exemptions to them, since each is test support other packages' tests import; it also lifts `Map` for `src/features/logs/lib/metric-registry.ts` (Effect's metric registry is a native `Map`) and `node:zlib` for `src/features/images/lib/png-images.ts` (synchronous deflate and CRC-32). Its suites in `tests/` cover the helpers with parsing logic of their own (`gif-animation.ts`); the other helpers are tested through the suites that use them.

```sh
npm run fmt          # format
npm run fmt:check    # format check
npm run lint         # house rules, the Effect language service and the type check
npm run typecheck    # the Effect-patched tsc on every tsconfig*.json project
```
