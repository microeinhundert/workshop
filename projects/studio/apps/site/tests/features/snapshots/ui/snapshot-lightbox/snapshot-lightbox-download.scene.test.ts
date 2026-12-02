// @vitest-environment happy-dom

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import { RELEASES_NOTICE } from '@microeinhundert/studio-image-search/shared/model/snapshot-releases-notice.ts';
import { Effect, Option, Struct } from 'effect';

import { commonsSnapshotDetail } from '#tests/helpers/snapshot-fixtures.ts';
import { SnapshotPanelHost } from '#tests/helpers/snapshot-panel-host.ts';

/**
 * The panel of a detail, loaded.
 */
const panelOf = (detail: SnapshotDetail) => {
  return HtmlScene.make(SnapshotPanelHost, {
    detail: Option.some(detail),
    isFailed: false,
  });
};

/**
 * A photograph the rights allow to be downloaded in full: no restriction, its original on the Commons upload host.
 */
const DOWNLOADABLE: SnapshotDetail = {
  ...commonsSnapshotDetail(7),
  restrictions: [],
};

/**
 * The link that downloads the original.
 */
const DOWNLOAD_ORIGINAL = HtmlLocator.role('link', {
  name: 'Download JPEG',
});

/**
 * The link that downloads the smaller preview, which only an unavailable original offers.
 */
const DOWNLOAD_PREVIEW = HtmlLocator.role('link', {
  name: 'Download the smaller preview instead (not the original)',
});

describe('Snapshot lightbox download', () => {
  it.effect('offers the original through the Worker, with its attribution manifest beside it', () => {
    return Effect.gen(function* () {
      const scene = yield* panelOf(DOWNLOADABLE);

      scene
        .expect(DOWNLOAD_ORIGINAL)
        .toHaveAttribute('href', '/snapshots/commons%3A7/original')
        .expect(DOWNLOAD_ORIGINAL)
        .toHaveAttribute('download', '')
        .expect(
          HtmlLocator.role('link', {
            name: 'Attribution manifest',
          }),
        )
        .toHaveAttribute('href', '/snapshots/commons%3A7/attribution');
    });
  });

  it.effect('states that copyright permission alone does not establish model or property releases', () => {
    return Effect.gen(function* () {
      const scene = yield* panelOf(DOWNLOADABLE);

      scene.expect(Locator.text(RELEASES_NOTICE)).toExist();
    });
  });

  it.effect('says why the original is unavailable and offers the preview only as an explicit, labelled choice', () => {
    return Effect.gen(function* () {
      const scene = yield* panelOf(Struct.omit(DOWNLOADABLE, ['download']));

      scene.expect(Locator.text('The provider names no original file for this photograph.')).toExist().expect(DOWNLOAD_PREVIEW).toHaveAttribute('href', '/snapshots/commons%3A7/original?variant=preview').expect(DOWNLOAD_ORIGINAL).toHaveCount(0);
    });
  });

  it.effect('offers no file for unknown reuse rights, explains it, and leaves the source page', () => {
    return Effect.gen(function* () {
      const scene = yield* panelOf({
        ...DOWNLOADABLE,
        licence: {
          kind: 'unknown',
        },
      });

      scene
        .expect(Locator.text('Its reuse rights are unknown or conflicting, so Studio offers no file of it. The source page stays available.'))
        .toExist()
        .expect(DOWNLOAD_ORIGINAL)
        .toHaveCount(0)
        .expect(DOWNLOAD_PREVIEW)
        .toHaveCount(0)
        .expect(
          HtmlLocator.role('link', {
            name: 'View on Wikimedia Commons',
          }),
        )
        .toExist();
    });
  });

  it.effect('names the restrictions a provider states and offers no file', () => {
    return Effect.gen(function* () {
      const scene = yield* panelOf(commonsSnapshotDetail(7));

      scene.expect(Locator.text('The provider states restrictions on its reuse (personality)')).toExist().expect(DOWNLOAD_ORIGINAL).toHaveCount(0).expect(DOWNLOAD_PREVIEW).toHaveCount(0);
    });
  });
});
