import { expect, type Page, test } from '@playwright/test';

import { focusOn, scrollOffset } from '#src/shared/api/specs/page-dom.ts';
import { expectLightboxClosed, expectLightboxOn, lightboxControl, openLightbox, snapshotTile } from '#src/shared/api/specs/snapshot-gallery.ts';
import { routeSnapshotImages } from '#src/shared/api/specs/snapshot-images.ts';

/**
 * The size of a phone's window: narrow, so the gallery's tiles lie in one column far below where the page starts.
 */
const PHONE_WINDOW = {
  height: 700,
  width: 390,
};

/**
 * How long the test gets, in milliseconds: the page is hydrated and searched before the lightbox opens.
 */
const TEST_TIME = 90_000;

/**
 * How long the page gets to finish scrolling the focused tile into view, in milliseconds.
 */
const SCROLL_SETTLE_TIME = 1000;

/**
 * The search words the person types before opening a snapshot.
 */
const SEARCH_WORDS = 'Biergarten';

/**
 * The search box of the filters.
 */
const searchBox = (page: Page) => {
  return page.getByRole('searchbox', {
    name: 'Search',
  });
};

/**
 * Searches for {@link SEARCH_WORDS} and scrolls the gallery down to the fifth snapshot, returning how far the page is
 * scrolled.
 */
const searchAndScrollDown = async (page: Page) => {
  await searchBox(page).pressSequentially(SEARCH_WORDS);
  await expect(snapshotTile(page, 'Biergarten 5')).toBeVisible();
  await focusOn(snapshotTile(page, 'Biergarten 5'));
  await page.waitForTimeout(SCROLL_SETTLE_TIME);

  const scrolledTo = await scrollOffset(page);

  expect(scrolledTo).toBeGreaterThan(0);

  return scrolledTo;
};

/**
 * Opens the gallery in a phone's window, with the provider's photographs answered locally.
 */
const openGalleryOnPhone = async (page: Page) => {
  await routeSnapshotImages(page);
  await page.setViewportSize(PHONE_WINDOW);
  await page.goto('/snapshots');
};

test('opens a snapshot, moves to the next and closes the lightbox, keeping the scroll position and the filters', async ({ page }) => {
  test.setTimeout(TEST_TIME);
  await openGalleryOnPhone(page);

  const scrolledTo = await searchAndScrollDown(page);

  await test.step('open the fifth snapshot', () => {
    return openLightbox(page, 5);
  });
  await test.step('move to the next snapshot', async () => {
    await page.keyboard.press('ArrowRight');
    await expectLightboxOn(page, 6);
  });
  await lightboxControl(page, 'Close snapshot').press('Enter');
  await expectLightboxClosed(page);

  await expect(searchBox(page)).toHaveValue(SEARCH_WORDS);
  await expect
    .poll(() => {
      return scrollOffset(page);
    })
    .toBe(scrolledTo);
});
