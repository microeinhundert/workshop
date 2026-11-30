// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { SnapshotCursorSchema } from '@studio/image-search/shared/model/snapshot-cursor.ts';
import { ProviderNotConfigured } from '@studio/image-search/shared/model/snapshot-failures.ts';
import { Effect } from 'effect';

import { SnapshotsPageNoDeps } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { SnapshotSearchError } from '#src/shared/model/snapshot-search-failures.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The first page of the gallery: one snapshot, and the cursor of a next page.
 */
const FIRST_PAGE = {
  nextCursor: SnapshotCursorSchema.make('next'),
  scan: CLEAN_SCAN,
  snapshots: [commonsSnapshotTakenOn(1, '2021-11-28')],
};

/**
 * The second and last page of the gallery.
 */
const LAST_PAGE = {
  scan: CLEAN_SCAN,
  snapshots: [commonsSnapshotTakenOn(2, '2024-06-02')],
};

/**
 * The page's control that loads the next page.
 */
const SHOW_MORE = HtmlLocator.role('button', {
  name: 'Show more',
});

/**
 * The tile of a snapshot, by its title.
 */
const tileOf = (title: string) => {
  return HtmlLocator.role('link', {
    name: title,
  });
};

/**
 * A scene of the Snapshot Finder's page.
 */
const snapshotsScene = HtmlScene.make(SnapshotsPageNoDeps, {
  route: StudioRoute.Snapshots(),
});

describe('Snapshots page scene', () => {
  it.effect('announces the loading snapshots while the first page loads', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      scene.keepPending('snapshots').expect(Locator.tag('output')).toHaveText('Loading snapshots');
    });
  });

  it.effect('shows each snapshot with its source, capture date and original size, linking to its page at the source', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      scene
        .loaded('snapshots', [FIRST_PAGE])
        .expect(tileOf('Photo 1'))
        .toHaveText('Wikimedia CommonsTaken Nov 28, 2021 · 4000 × 3000 · 12 MPLocation unknownCC BY-SA 4.0 · Credit the creator · Share alikeNo authenticity guarantee')
        .expect(tileOf('Photo 1'))
        .toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:Photo_1.jpg');
    });
  });

  it.effect('loads the next page when "Show more" is pressed, and says when the gallery ends', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      scene.loaded('snapshots', [FIRST_PAGE]).click(SHOW_MORE).loadedMore('snapshots', LAST_PAGE).expect(tileOf('Photo 2')).toExist().expect(Locator.text('That is every snapshot for this search.')).toExist();
    });
  });

  it.effect('shows why the search failed when it has nothing to show', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      scene
        .loadFailed(
          'snapshots',
          SnapshotSearchError.make({
            message: 'Set WIKIMEDIA_USER_AGENT to the user agent that identifies this Studio to Wikimedia',
            provider: 'commons',
            reason: ProviderNotConfigured.make(),
          }),
        )
        .expect(HtmlLocator.role('alert'))
        .toHaveText('Set WIKIMEDIA_USER_AGENT to the user agent that identifies this Studio to Wikimedia');
    });
  });

  it.effect('offers the next page when no snapshot of the first page passed the filters', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      scene
        .loaded('snapshots', [
          {
            nextCursor: SnapshotCursorSchema.make('next'),
            scan: CLEAN_SCAN,
            snapshots: [],
          },
        ])
        .click(SHOW_MORE)
        .loadedMore('snapshots', LAST_PAGE)
        .expect(tileOf('Photo 2'))
        .toExist();
    });
  });

  it.effect('writes only the chosen filter into the address', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      scene
        .loaded('snapshots', [FIRST_PAGE])
        .change(
          HtmlLocator.role('combobox', {
            name: 'Original size',
          }),
          '6',
        )
        .resolve(
          Router.PatchSearch.make({
            history: 'replace',
            patch: {
              minMegapixels: 6,
            },
            route: StudioRoute.Snapshots(),
            scroll: false,
          }),
          'navigated',
        );
    });
  });

  it.effect('draws the filters as a search form that, without JavaScript, submits them to its address', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      scene.keepPending('snapshots').expect(HtmlLocator.role('search')).toHaveAttributes({
        action: '/snapshots',
        'aria-label': 'Snapshot filters',
        method: 'get',
        novalidate: '',
      });
    });
  });

  it.effect('writes a camera model into the address as it is typed', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      scene
        .loaded('snapshots', [FIRST_PAGE])
        .type(
          HtmlLocator.role('searchbox', {
            name: 'Camera model',
          }),
          'X100V',
        )
        .resolve(
          Router.PatchSearch.make({
            history: 'replace',
            patch: {
              cameraModel: 'X100V',
            },
            route: StudioRoute.Snapshots(),
            scroll: false,
          }),
          'navigated',
        );
    });
  });

  it.effect('names what the search looked for and why nothing passed, and offers to widen the search, one constraint at a time', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotsPageNoDeps, {
        route: StudioRoute.Snapshots({
          search: {
            minMegapixels: 24,
          },
        }),
      });

      scene
        .loaded('snapshots', [
          {
            scan: {
              ...CLEAN_SCAN,
              candidates: 50,
              dropped: {
                ...CLEAN_SCAN.dropped,
                'capture-date': 41,
                resolution: 9,
              },
            },
            snapshots: [],
          },
        ])
        .expect(
          HtmlLocator.role('list', {
            name: 'What the search looked for',
          }),
        )
        .toHaveText(
          'Capture date: in the last five yearsCountry: Any countryPlace: AnywhereLocation evidence: Strict: the camera’s coordinates or capture-location metadataLicence: Commercial use with changes (CC0, public domain, CC BY, CC BY-SA)Original size: At least 24 MPOrientation: Any orientationAspect ratio: Any aspect ratioCamera: Any cameraSetting: Indoors or outdoorsPhotos with no setting evidence: Keep themAuthenticity: Reviewable: no AI, stylized or heavily processed photos',
        )
        .expect(
          HtmlLocator.role('list', {
            name: 'Why candidates were left out',
          }),
        )
        .toHaveText('41 left out: capture date unknown, unclear or outside the last five years9 left out: original too small or of unknown size')
        .expect(
          HtmlLocator.role('link', {
            name: 'Drop “At least 24 MP”',
          }),
        )
        .toHaveAttribute('href', '/snapshots')
        .expect(
          HtmlLocator.role('link', {
            name: 'Include noncommercial licences (CC BY-NC, CC BY-NC-SA)',
          }),
        )
        .toHaveAttribute('href', '/snapshots?licenceMode=noncommercial&minMegapixels=24');
    });
  });

  it.effect('warns that filters may limit coverage when the request budget ended the scan', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      scene
        .loaded('snapshots', [
          {
            ...FIRST_PAGE,
            scan: {
              ...CLEAN_SCAN,
              candidates: 200,
              isBudgetSpent: true,
              requests: 4,
            },
          },
        ])
        .expect(Locator.text('Filters may limit coverage: 200 candidates checked in 4 requests, and more may match further on.'))
        .toExist();
    });
  });
});
