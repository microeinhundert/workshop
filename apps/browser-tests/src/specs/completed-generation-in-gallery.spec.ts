import { expect } from '@playwright/test';

import { test } from '#src/specs/recorded-test.ts';

test('shows the completed generation in the gallery and opens its result', async ({ page, rest }) => {
  await page.goto('/generations');

  await expect(page.getByText('1 generation shown')).toBeVisible();
  await expect(
    page.getByText('Ready', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByAltText('Generated person composition')).toHaveJSProperty('complete', true);
  await rest();

  await page
    .getByRole('link', {
      exact: true,
      name: 'View composition',
    })
    .click();

  await expect(page).toHaveURL(/\/results\//u);
  await expect(
    page.getByRole('heading', {
      name: 'Your composition',
    }),
  ).toBeVisible();
  await expect(page.getByRole('main').getByRole('img').first()).toHaveJSProperty('complete', true);
});
