# @studio/test-kit

Test support that knows nothing of the Site, for every package's tests: scripted operations, fetch and HTTP client stubs, a recording console, metric and log helpers, image fixtures, component interaction helpers, a host for Effect UI views and accessibility checks. It has no runtime `@studio/*` dependency (only the shared configurations as devDependencies), so any `app`, `library` or `tooling` package can use it in its tests; Turborepo's boundaries keep `config` packages from depending on it. The package carries the Turborepo tag `library`.

## Modules

Modules are imported by path with their extension: `@studio/test-kit/<module>.ts`.

| Module                  | What it is                                                                                                                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripted-operation.ts` | `scriptedOperation`, `answerNext`, `answerAlways`, `recordedCalls`, `forgetCalls`: a double of a port operation that records calls.                                                    |
| `fetch-stub.ts`         | `scriptedFetch` and `respondWith` (scripted `fetch` doubles that record calls) and the readers `createRequests`, `firstRequest`, `bodyText`.                                           |
| `http-client-stub.ts`   | `stubClient`: an `HttpClient` that sends through a given `fetch`, provided as `FetchHttpClient.Fetch`.                                                                                 |
| `recorded-console.ts`   | `recordedConsole`: a console that records the lines of the JSON logger by level.                                                                                                       |
| `structured-logs.ts`    | `structuredLogs`: the logger layer that writes message and annotations to `TestConsole`.                                                                                               |
| `metric-registry.ts`    | `freshMetricRegistry`, `withFreshMetrics`: runs a case with its own `Metric.MetricRegistry`.                                                                                           |
| `metrics.ts`            | `counted`, `countOf`: read counters by name and attributes.                                                                                                                            |
| `png-images.ts`         | `png`: encodes test PNGs of a given size, color or noise, alpha and ICC profile.                                                                                                       |
| `heic-images.ts`        | `heic`: a 512×384 HEIC photo of one flat gray, encoded by macOS `sips`.                                                                                                                |
| `gif-images.ts`         | `gif`: a 512×384 single-frame GIF of one flat gray, encoded by macOS `sips`.                                                                                                           |
| `gif-animation.ts`      | `animatedGif`: a single-frame GIF made a two-frame animation by repeating its first frame.                                                                                             |
| `jpeg2000-images.ts`    | `jpeg2000`: a 512×384 JPEG 2000 (JP2) of one flat gray, encoded by macOS `sips`.                                                                                                       |
| `ico-images.ts`         | `ico`: a 256×256 ICO of one flat gray, encoded by macOS `sips`.                                                                                                                        |
| `jpeg-segments.ts`      | `withJpegSegments`, `jpegSegments`, `exifOrientation`, `multiPictureIndex`, `iccSegments`, `XMP_WITH_GPS`, `IPTC_RECORD`: add and read JPEG marker segments.                           |
| `icc-profiles.ts`       | `iccProfile`: a valid ICC v2 RGB display profile of a given gamma, optionally padded past one JPEG APP2 segment.                                                                       |
| `big-endian.ts`         | `uint16`, `uint32`, `int32`: big-endian integer bytes for the image fixtures.                                                                                                          |
| `component-views.ts`    | `renderScoped`, `renderForTest`, `settled`, `quiet`, `interact`, `click`: render Remix components and wait for observable outcomes.                                                    |
| `rendered-view.ts`      | `renderedView`: server-renders a stateless Effect UI view in a host that holds nothing and hydrates it, succeeding with the element holding it.                                        |
| `kit-dialogs.ts`        | `startedDialog`: the Model of an open dialog of Effect UI kit past its starting style, decoded with the kit's `Dialog.model`, for a Scene to pass `givenChild(Dialog, …)`.             |
| `server-markup.ts`      | `placedServerMarkup`: places a server render's markup in the test document for the scope, unhydrated, for an open popover or modal dialog happy-dom cannot hydrate.                    |
| `view-queries.ts`       | `textsOf`, `attributesOf`, `attributeOf`: read the text and attributes of the elements a selector matches in a rendered view.                                                          |
| `accessibility.ts`      | `accessibilityViolations`: every axe-core rule an element breaks in the test document, as `<rule>: <selector>` (`color-contrast` and `region` left out, which happy-dom cannot judge). |
| `html-captures.ts`      | `capturesOf`: the first capture group of every match of a pattern in a rendered page.                                                                                                  |
| `first-of.ts`           | `firstOf`: the first item of a list as an effect that fails when the list is empty.                                                                                                    |
| `temporary-files.ts`    | `temporaryDirectory`, `writeFiles`, `readJson`: a scoped temporary directory holding fixture files, and the JSON a file of it holds.                                                   |
| `css-layers.ts`         | A setup file (`test.setupFiles`) that lets happy-dom insert the cascade-layered rules of Remix's UI kit by unwrapping a layer it cannot parse.                                         |
| `wire.ts`               | `WireValue`, `encodeJson`, `decodeJson`: untyped wire values for protocol tests.                                                                                                       |
| `unused-crypto.ts`      | `unusedCrypto`: real Web Crypto `Aead` and `SecureRandom` services for a test that never reaches encryption.                                                                           |

A helper that knows the Site stays in `apps/site/tests/helpers/`, the R2 bucket doubles among them.

## Development

The package follows the code rules of `apps/site/CONVENTIONS.md`. Its modules live in `testing/`, which the lint preset treats as test code; `vite.config.ts` lifts `Map` for `testing/metric-registry.ts` (Effect's metric registry is a native `Map`) and `node:zlib` for `testing/png-images.ts` (synchronous deflate and CRC-32). Its suites in `tests/` cover the helpers with parsing logic of their own (`gif-animation.ts`); the other helpers are tested through the suites that use them.

```sh
npm run fmt          # format
npm run fmt:check    # format check
npm run lint         # house rules, the Effect language service and the type check
```
