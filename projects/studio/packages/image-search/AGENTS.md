# studio-image-search: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the Studio's [`AGENTS.md`](../../AGENTS.md).

## Where code goes

- `src/shared/model/` holds the records, rules and ports; `src/shared/lib/` the search itself. A provider is a folder of `src/features/<provider>/`: `api/` talks HTTP on the given `HttpClient`, `model/` normalizes its answers into the canonical record.
- A new provider is a `SnapshotProvider` port, a host list in `snapshot-download-hosts.ts` (`SNAPSHOT_ORIGINAL_HOSTS` and `SNAPSHOT_VARIANT_HOSTS` for downloads, an `…_IMAGE_HOSTS` list for a page's `img-src`), and a row in the README's settings table.
- Provider failures are the tagged reasons of `snapshot-failures.ts`. A failure's `cause` is a `ServerOnlyCause` and is never encoded.
- Change the paging (`lib/snapshot-round.ts`, `snapshot-scan.ts`, `snapshot-search.ts`, `search-position.ts`, `model/snapshot-cursor.ts`) only together with its TLA+ model [`tooling/models/SnapshotPaging.tla`](tooling/models/README.md): `npm run test:models` checks every configuration against its expected exit code.

## How the paging works

- One cursor holds one position per provider (`start`, the provider's own continuation, or `ended`, which stays ended) and, when the page ended inside a round, `resumed`: the providers whose pages formed the round (at most three) and the origin keys of that round's photographs shown so far, at most `MAX_ROUND_CANDIDATES` (the three page sizes together, 120; `MAX_CURSOR_LENGTH` is the longest such cursor).
- A round's pages are merged before any candidate is judged (`snapshot-round.ts`: each photograph once, led by the most trusted provider's record, every origin in `alsoFrom`), and judged in that order until the page is full. The next page asks the same providers at the same positions (the application's provider cache serves them, about ten minutes), merges them the same way and leaves out the photographs `resumed` names.
- A candidate the page dropped is judged, and dropped, again by the next page, so a round's counts add up only for the snapshots it kept.
- A provider that fails transiently in a round keeps its position and is asked again by a later round; only the providers that answered advance. Its keys are not carried on in `resumed`, which keeps it within the round's size. A provider that fails for another reason counts as ended in the cursor (`cursorPositionOf`).
- A listing of a photograph that a page of an earlier round showed is merged into it when it is kept, with its origin in `alsoFrom`.

## Provider facts the code does not confess

- **Openverse.** Its search words are those of `searchQueryOf` with the `OR` of the CirrusSearch groups written as `|` (Openverse reads no other CirrusSearch syntax), and it asks for no area. `indexed_on` is the time Openverse indexed the image and is never read as a capture date. The Commons origin comes from `foreign_landing_url` of the form `commons.wikimedia.org/w/index.php?curid=<page id>` when `source` is `wikimedia`.
- **Commons.** Continuation keeps only `continue` and `gsroffset`, so the fixed search parameters are never overridden. A camera location is the file page's primary GeoData coordinate on Earth whose type is absent or `camera`, or the EXIF `GPSLatitude` and `GPSLongitude`; a secondary coordinate, `ObjectLatitude`, `ObjectLongitude` and `CountryCodeDest` name the depicted place and are never read. `CountryCodeCreated` is capture-location metadata; the bare `CountryCode` may name the location shown and never counts. The `nearcoord:` term (CirrusSearch's coordinate keyword) is unverified against the live search.
- **Flickr.** The license ids come from `flickr.photos.licenses.getInfo`, read once a day and resolved by the Creative Commons terms address; a list with none the finder can classify is an unreadable answer, since an empty `license` would ask for every licence. `tag_mode=any` stands in for the OR that Flickr's text search lacks, and a `nearcoord:` term becomes the `bbox` covering its circle (`model/flickr-words.ts`); both are unverified against the live API. A refused key (error codes 95 to 100) fails `ProviderNotConfigured` without Flickr's message, which may quote the key; an HTTP 429 is `ProviderRateLimited`, any other error `ProviderUnavailable`. A download variant exists only when `getInfo` (`usage.candownload`) and `getSizes` (`candownload`) both allow it and `getSizes` lists an `Original` on the image host. `detail` reads the EXIF device, exposure, lens and the day of `Date and Time (Original)`, never a serial number or the artist; the taken date's source `description` becomes `camera` in a detail only when the EXIF day agrees (a different EXIF day is conflicting).

## Tests

- `npm test` runs project `unit`. Commons and Openverse fixtures (`tests/features/<provider>/fixtures/`) are trimmed real responses; two Openverse Wikimedia vector drawings are read as photographs by the tests that need them. Flickr fixtures are shaped from the documented API, not captured, because `api.flickr.com` was not reachable when they were written.
- The `*.live.test.ts` suites form project `live` and run only with `npm run test:live` (the README's Development section has the settings).
- `tests/shared/lib/snapshot-search.model.test.ts` is the model check; `npm test` leaves it out.
- `tests/shared/model/snapshot-id.skill.test.ts` reads the plugin skill's snapshot ID table; the plugin's checks are in [`../plugin-cli/AGENTS.md`](../plugin-cli/AGENTS.md).
