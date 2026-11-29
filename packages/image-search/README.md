# @studio/image-search

The Snapshot Finder's search over photograph providers. A **snapshot** is a provider photograph the finder found (`GLOSSARY.md`); this package turns a provider's answers into one canonical record and keeps out the ones the strict rules refuse. It depends on nothing but Effect, and its adapters run on the HTTP client they are given, so the Site's Worker and the tests share them.

## Modules

- `src/shared/model/`: the canonical record (`snapshot.ts`), the snapshot id `<provider>:<providerId>` (`snapshot-id.ts`), the capture-date evidence (`capture-date.ts`) and the strict capture-date rule of the rolling five-year window in Europe/Berlin (`capture-window.ts`), the opaque search cursor (`snapshot-cursor.ts`), the page of a search (`snapshot-page.ts`), the provider port (`snapshot-provider.ts`) and the failures (`snapshot-failures.ts`): a provider error carries the provider, a message and one tagged reason (`ProviderNotConfigured`, `ProviderUnavailable`, `ProviderRateLimited` with the optional `retryAfter` seconds, `ProviderResponseInvalid`); a failure's `cause` (`failure-cause.ts`) stays on the server and is never encoded.
- `src/shared/lib/snapshot-search.ts`: one page of the gallery's search, through the provider port, kept to the snapshots whose capture date passes the rule.
- `src/features/commons/`: the Wikimedia Commons adapter: a file search in namespace 6 answered in one batch with each file's `imageinfo`, continued with Commons's own continuation (only `continue` and `gsroffset`, which never override the fixed search parameters), under one deadline for the whole search, and its normalization (`commons-snapshots.ts`, `commons-capture-date.ts`). Only the description page's and the camera's `DateTimeOriginal` count as a capture date; the upload timestamp is never read. `CommonsProvider.layerNoDeps` provides the provider and still needs an `HttpClient`. `COMMONS_IMAGE_HOSTS` lists the hosts a page must allow in `img-src`.

## Settings

| Setting                | Required         | What it is                                                                                                                                                                                                                                                                            |
| ---------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WIKIMEDIA_USER_AGENT` | yes, for Commons | The identifying user agent of every Commons request, as [Wikimedia's policy](https://meta.wikimedia.org/wiki/User-Agent_policy) asks: a client name and a way to reach its operator. A search fails with a `ProviderNotConfigured` reason that names the setting while it is missing. |

## Tests

`npm test` runs the unit suites (project `unit`), on trimmed fixtures captured from real Commons responses in `tests/features/commons/fixtures/`. The live smoke suites (`*.live.test.ts`, project `live`) reach the providers over the network and run only with `npm run test:live`, outside `npm run check`:

```sh
SNAPSHOTS_LIVE=1 WIKIMEDIA_USER_AGENT='<client>/<version> (<contact>)' npm run test:live
```
