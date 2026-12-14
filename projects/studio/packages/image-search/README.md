# @microeinhundert/studio-image-search

The Snapshot Finder's search over photograph providers. A **snapshot** is a provider photograph the finder found (the Studio's [`GLOSSARY.md`](../../GLOSSARY.md)); this package turns a provider's answers into one canonical record and keeps out the ones the strict rules refuse. It depends on nothing but Effect and `@microeinhundert/effect-kit`, and its adapters run on the HTTP client they are given, so any runtime can supply its own. Private: it is not published.

## Usage

Build the providers on an `HttpClient`, give them to `SnapshotProviders`, and search with `searchSnapshots`. The search needs the blocks of providers that asked to wait (`MemoryProviderBlocks` keeps them for the running isolate):

```ts
import { DEFAULT_SNAPSHOT_FILTERS, SnapshotProviders } from '@microeinhundert/studio-image-search';
import { CommonsProvider, FlickrProvider, MemoryProviderBlocks, OpenverseProvider, searchSnapshots } from '@microeinhundert/studio-image-search/server';

const providers = Layer.effect(
  SnapshotProviders,
  Effect.gen(function* () {
    return SnapshotProviders.of({
      providers: [yield* CommonsProvider.make, yield* OpenverseProvider.make, yield* FlickrProvider.make],
    });
  }),
);

const page = searchSnapshots({
  filters: { ...DEFAULT_SNAPSHOT_FILTERS, scene: 'holiday-travel' },
}).pipe(Effect.provide(providers), Effect.provide(MemoryProviderBlocks.layer));
// Still needs an `HttpClient` in its environment.
```

The next page is the same call with the `cursor` the page returned. The providers read their [settings](#settings) from the Effect configuration.

## Reference

### What a snapshot is

A snapshot is one canonical record, whatever provider it came from, with its ID `<provider>:<providerId>` (`commons:<digits>`, `flickr:<digits>`, `openverse:<uuid>`; a malformed ID fails to decode) and the evidence the rules judge:

- **Capture date.** Only a date the photograph states counts, never the time a provider uploaded or indexed it; `detail` keeps the upload date apart.
- **Licence.** Its kind and obligations, and what each mode (`commercial`, `noncommercial`) allows. A no-derivatives licence and an unknown one never pass.
- **Camera.** The device its own EXIF names.
- **Authenticity.** How far the photograph can be taken as unprocessed, with the evidence strings. The creator's own statement is `creator-declared-sooc` and is never verified.
- **Location.** Where it was taken and the class of evidence: `gps` (the camera's coordinate), `metadata` (explicit capture-location metadata), `inferred` (the words of categories and tags) or `unknown`. A depicted place and the uploader's location are never read.
- **Setting.** Indoor or outdoor, from the evidence a provider gives; a photograph with no evidence passes the setting rule only in the lenient mode.

### Searching

`searchSnapshots` returns one page of a gallery's search over the providers it is given:

- **Strict by default.** The filters start from `DEFAULT_SNAPSHOT_FILTERS`. A snapshot passes only if it is dated within the rolling five calendar years in Europe/Berlin, its licence passes the mode, and it passes every other filter (resolution, orientation, aspect, camera, setting, authenticity, location). Each candidate is judged by the first rule that drops it. The page reports how many candidates it judged and how many each rule dropped, and ranks edited snapshots after the others.
- **The words.** A scene is one of eight presets with German and English synonyms (a fixed word table, no language understanding). `searchQueryOf` turns the preset, the chosen place or country and the free text into the words a provider searches for, once for the whole search.
- **A page.** It holds up to `pageSize` snapshots (at most and by default `PAGE_TARGET`, 40). Every provider that still has results is asked for its next bounded page at once, round after round, until the page is full, every provider's results end or fail, or each provider has been asked `REQUEST_BUDGET` (4) times; the page then says the budget stopped it (`isBudgetSpent`).
- **One cursor.** The page's cursor holds a position per provider and continues the search right after the last snapshot shown: nothing is skipped or shown twice, except that a cursor older than the providers' cached answers may repeat or skip a few results. A photograph that several providers list is shown once, led by the most trusted provider's record, with every origin in `alsoFrom`.
- **A provider that fails** (`ProviderNotConfigured`, `ProviderUnavailable`, `ProviderRateLimited` with its `retryAfter` seconds, `ProviderResponseInvalid`) leaves the others' results standing and is listed in the page with its message and reason. One that asked to wait is skipped by every later search of the running isolate until its wait ends (`ProviderBlocks`). The search fails only when every provider failed.
- **Duplicates by design.** After a provider failed in a round, its photographs come on a later page, so one the other provider already showed may appear again under its own ID with the same origin key; two providers that list one photograph on different pages cannot be merged by a stateless cursor. A consumer shows a photograph once by its origin key (`originKeyOf`). The paging model [`tooling/models/SnapshotPaging.tla`](tooling/models/README.md) checks these guarantees.

`snapshotDetail` (`shared/lib/snapshot-detail.ts`) answers the detail of one snapshot from the provider its ID names: the snapshot without its grid thumbnail, with a large preview, a plain-text description, the attribution, the restrictions, the exposure and lens of the EXIF without serial numbers, the upload date and the download variant. A photograph a provider does not hold fails `SnapshotNotFoundError`. A failure's `cause` (`ServerOnlyCause` of `@microeinhundert/effect-kit`) stays on the server and is never encoded.

### Providers

- **Wikimedia Commons** (`features/commons/`) searches files in namespace 6 with their `imageinfo` in one batch and needs `WIKIMEDIA_USER_AGENT`. It states the capture date (the description page's and the camera's `DateTimeOriginal`), the camera (EXIF `Make` and `Model`), and the licence, classified from the `License` code and the short name (`unknown` when they disagree). Its setting comes from the categories alone. Provider HTML is reduced to plain text. `COMMONS_IMAGE_HOSTS` lists the hosts a page must allow in `img-src`.
- **Openverse** (`features/openverse/`) searches `api.openverse.org/v1/images/`, anonymously or as a registered client. It states no capture date, camera or authenticity, so an Openverse snapshot fails the strict capture-date rule unless its origin gives a date: for a Wikimedia image, the Commons origin `commons:<page id>` is kept in `alsoFrom` and the search shows the Commons record, which carries the date. Vector drawings and previews off `OPENVERSE_IMAGE_HOSTS` count as unreadable.
- **Flickr** (`features/flickr/`) is off unless configured: it searches only while `FLICKR_API_KEY` is set and the operator confirmed the key's permitted use with `FLICKR_KEY_USE_CONFIRMED=true`; otherwise every search and detail fails with a `ProviderNotConfigured` reason that names the missing setting, before any request is made. `isFlickrOn` is the same check for a page policy, which allows `FLICKR_IMAGE_HOSTS` in `img-src` only while it holds. The key goes out only in the form body of a `POST`, never in an address, so no log, trace, error message or cache key holds it, and a Flickr answer is never cached. The taken date follows Flickr's granularity (a day, a month or a year, which the capture-window rules hold to their precision) and counts as none when it is circa or flagged unknown. A geotag counts as the camera's coordinate only at street accuracy; tags such as `sooc` are the owner's word, never proof, so authenticity stays `unknown`.

### Download rules

An application applies these before it fetches any file; they say what a download offers.

- `snapshot-rights.ts` re-checks the reuse rights and fails closed with `LicenceUnknown` (none stated, two that disagree or one it cannot classify), `LicenceNotPermitted` (the mode refuses the kind) or `ProviderRestricted` (the provider states restrictions, which it names and never circumvents).
- `snapshotDownloadOffer` picks the file: the provider's `original` or, only when asked for, the `preview`, and answers `Original`, `VariantOnly` or `Refused`. It refuses the original with `OriginalUnavailable` when the provider names none, names one off `SNAPSHOT_ORIGINAL_HOSTS` (the Commons upload host, Flickr's photo host and the Openverse host, over HTTPS on the default port), holds it in a format other than jpeg, png, tiff or webp, or states a size over `MAX_ORIGINAL_BYTES` (32 MiB).
- The attribution manifest is built from a fixed set of fields (title, creator, source, licence and its terms, attribution text, modification status, date checked, `RELEASES_NOTICE`), so it holds no credential and no EXIF.

### Geography

The boundaries are coarse country outlines for 20 European countries (`CountryCodeSchema`): a coordinate outside every one, such as one in the open sea or in a country the package does not bundle, has no country, so its snapshot's location is `unknown`. They are good enough to name a camera's country, not to survey a border. Nothing calls a geocoding service. A shortcut place is a box; a camera coordinate must lie inside it, and the circle around its centre that covers it is the `nearcoord:` term a search sends the provider. A country is not pushed to the provider as an area: its name is a word of the search and each candidate's camera coordinate is checked. A location filter holds an unknown location out always; inferred locations count only when the filter asks for them (`locationEvidence=with-inferred`).

### Settings

| Setting                                          | Required         | What it is                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------ | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WIKIMEDIA_USER_AGENT`                           | yes, for Commons | The identifying user agent of every Commons request, as [Wikimedia's policy](https://meta.wikimedia.org/wiki/User-Agent_policy) asks: a client name and a way to reach its operator. A search fails with a `ProviderNotConfigured` reason that names the setting while it is missing.                                                                                |
| `OPENVERSE_CLIENT_ID`, `OPENVERSE_CLIENT_SECRET` | no               | The client credentials of a registered Openverse client, read as `Redacted`. With both set, Openverse searches run as that client (OAuth2 `client_credentials`) with Openverse's higher limits; with either missing, they run anonymously. Openverse refusing the credentials fails its searches with a `ProviderNotConfigured` reason that names both settings.     |
| `FLICKR_API_KEY`, `FLICKR_KEY_USE_CONFIRMED`     | no               | The Flickr API key, read as `Redacted`, and the operator's explicit confirmation (`true`) that the key's terms permit this use. Flickr is on only with both set; without them its status shows the configuration issue and no Flickr request is made. Flickr refusing the key fails its searches with a `ProviderNotConfigured` reason that names the key's setting. |

### Entries

- `.`: the records and rules (the `model/` modules) from the barrel `src/app/image-search.ts`. The browser bundle takes them.
- `./server`: the provider adapters, the search and the provider blocks (`src/app/server.ts`). They fetch from the providers, so only the Worker loads them, and the browser bundle does not.
- `./testing`: test helpers for packages that test against the search: the snapshot and detail builders (`snapshotWith`, `takenOn`, `detailWith`) with the addresses they use, the test day the capture window counts from (`onTestDay`), a scripted provider (`providerScripted`), and builders of Commons API answers typed by the adapter's response schemas (`commonsSearchAnswer`, `commonsDetailAnswer`), so a stand-in for Commons stops compiling when the adapter reads a field otherwise.

## Limits

- A provider that fails for another reason than a wait (`ProviderNotConfigured`, such as Flickr turned off, or `ProviderResponseInvalid`) counts as ended in the cursor, so a one-off invalid response ends that provider's results for the rest of the search.
- The package does no geocoding and bundles no country outside the 20 of `CountryCodeSchema`.

## Development

`npm run test --workspace=@microeinhundert/studio-image-search` runs the unit suites, and `npm run test:models --workspace=@microeinhundert/studio-image-search` model-checks the paging ([`tooling/models/`](tooling/models/README.md)). The live smoke suites reach the providers over the network and run only with `npm run test:live`, outside `npm run check`:

```sh
SNAPSHOTS_LIVE=1 WIKIMEDIA_USER_AGENT='<client>/<version> (<contact>)' npm run test:live  # Openverse needs no setting
SNAPSHOTS_LIVE=1 FLICKR_API_KEY='<key>' FLICKR_KEY_USE_CONFIRMED=true npm run test:live  # Flickr needs both; the Commons suite also needs its user agent
```

The Flickr live test is skipped, with the two settings named in its title, while `FLICKR_API_KEY` and `FLICKR_KEY_USE_CONFIRMED=true` are not both set, so the first command passes when Commons and Openverse do. How the package is organised, and what its tests and fixtures stand on, is in [`AGENTS.md`](AGENTS.md).
