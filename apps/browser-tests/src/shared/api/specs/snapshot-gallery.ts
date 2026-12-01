import { expect, type Locator, type Page } from '@playwright/test';
import { Function, RegExp } from 'effect';

/**
 * The button that opens the lightbox of the snapshot with the title: its tile in the gallery.
 */
export const snapshotTile = (page: Page, title: string) => {
  return page.getByRole('button', {
    exact: true,
    name: `Open ${title}`,
  });
};

/**
 * The lightbox that shows a snapshot, the modal dialog named "Snapshot detail".
 */
export const snapshotLightbox = (page: Page) => {
  return page.getByRole('dialog', {
    name: 'Snapshot detail',
  });
};

/**
 * A control of the lightbox by its name: its close button and the arrows to the previous and the next snapshot.
 */
export const lightboxControl = (page: Page, name: 'Close snapshot' | 'Next snapshot' | 'Previous snapshot'): Locator => {
  return snapshotLightbox(page).getByRole('button', {
    name,
  });
};

/**
 * Waits until the lightbox shows the snapshot with the title, its details panel loaded: the panel names the creator the
 * fake Commons gives every photograph. Only a window wide enough shows the panel beside the photograph.
 */
export const expectLightboxDetails = async (page: Page, title: string) => {
  await expect(snapshotLightbox(page)).toContainText(title);
  await expect(snapshotLightbox(page)).toContainText('Ada Example');
};

/**
 * The page id of the numbered photograph of the fake Commons, which its lightbox names in the address (`?snapshot=`).
 */
const FIRST_PAGE_ID = 1000;

/**
 * Waits until the lightbox is open on the numbered photograph of the fake Commons (`Biergarten <number>`): its close
 * button shows, and the address names the photograph.
 */
export const expectLightboxOn = async (page: Page, number: number) => {
  await expect(lightboxControl(page, 'Close snapshot')).toBeVisible();
  await expect(page).toHaveURL(new RegExp.RegExp(`snapshot=commons(?::|%3A)${RegExp.escape(String(FIRST_PAGE_ID + number))}(?:&|$)`, 'u'));
};

/**
 * Waits until the lightbox is closed: its close button is gone.
 */
export const expectLightboxClosed = async (page: Page) => {
  await expect(lightboxControl(page, 'Close snapshot')).toBeHidden();
  await expect(page).not.toHaveURL(/snapshot=/u);
};

/**
 * How long one click on a tile gets to find the tile uncovered and press it, in milliseconds.
 */
const CLICK_TIME = 3000;

/**
 * How long the presses on a tile get to open the lightbox, in milliseconds: a press that lands before the page is
 * hydrated does nothing, so it is made again until the lightbox shows.
 */
const OPEN_TIME = 15_000;

/**
 * Opens the lightbox of the numbered photograph with a click on its tile, which the page's heading never covers however
 * far the gallery is scrolled, pressing the tile again until the lightbox shows it, since a press before the page is
 * hydrated does nothing.
 */
export const openLightbox = async (page: Page, number: number) => {
  await expect(async () => {
    await snapshotTile(page, `Biergarten ${number}`).click({
      timeout: CLICK_TIME,
    });
    await expectLightboxOn(page, number);
  }).toPass({
    timeout: OPEN_TIME,
  });
};

/**
 * How many presses of Tab {@link tabTo} makes at most before it gives up: more than the page has controls before the
 * one it looks for.
 */
const MAX_TABS = 60;

/**
 * How long {@link isFocused} waits for the focus to be on a control, in milliseconds: the focus is there or not.
 */
const FOCUS_CHECK_TIME = 100;

/**
 * Whether the control has the focus now.
 */
const isFocused = (control: Locator) => {
  return expect(control)
    .toBeFocused({
      timeout: FOCUS_CHECK_TIME,
    })
    .then(Function.constTrue)
    .catch(Function.constFalse);
};

/**
 * Moves the focus to the control by pressing Tab from where it is, as a person who uses the keyboard alone does, and
 * fails when the control does not take the focus within `presses` presses (at most {@link MAX_TABS} by default).
 */
export const tabTo = async (page: Page, control: Locator, presses: number = MAX_TABS): Promise<void> => {
  if (await isFocused(control)) {
    return;
  }

  if (presses === 0) {
    await expect(control).toBeFocused();

    return;
  }

  await page.keyboard.press('Tab');
  await tabTo(page, control, presses - 1);
};

/**
 * Closes the lightbox with one press of the Escape key.
 */
export const closeLightboxWithEscape = async (page: Page) => {
  await page.keyboard.press('Escape');
  await expectLightboxClosed(page);
};
