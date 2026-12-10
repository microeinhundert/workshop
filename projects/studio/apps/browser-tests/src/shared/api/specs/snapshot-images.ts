import type { Page } from '@playwright/test';
import { Result } from 'effect';
import { Url } from 'effect/http';

/**
 * The canned PNG every stand-in image is, as a path: `assets/canned-result.png` of this package.
 */
const CANNED_IMAGE = Result.getOrThrow(Url.fromString('../../../../assets/canned-result.png', import.meta.url)).pathname;

/**
 * The hosts the snapshot providers serve their photographs from: Wikimedia's image hosts and Openverse's thumbnails.
 */
const PROVIDER_IMAGE_HOSTS = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\/|^https:\/\/api\.openverse\.org\//u;

/**
 * Answers every photograph of a snapshot provider the page asks for with the canned image, so the gallery shows the
 * same picture on every run and no request of the page reaches Wikimedia or Openverse.
 */
export const routeSnapshotImages = async (page: Page) => {
  await page.route(PROVIDER_IMAGE_HOSTS, async (route) => {
    await route.fulfill({
      contentType: 'image/png',
      path: CANNED_IMAGE,
    });
  });
};
