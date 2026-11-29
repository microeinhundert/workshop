import { assert, describe, it } from '@effect/vitest';

import { focusCell } from '#src/shared/ui/virtual-grid/focus-cell.ts';

/**
 * A cell holding a link below a spacer taller than the window, beside an open dialog with a button, for each test to
 * focus from with the page scrolled to its top.
 */
const page = () => {
  const spacer = document.createElement('div');
  spacer.setAttribute('style', 'height: 200vh;');
  const cell = document.createElement('div');
  const link = document.createElement('a');
  link.setAttribute('href', '/image');
  link.append('Open');
  cell.append(document.createElement('span'), link);
  const dialog = document.createElement('dialog');
  dialog.setAttribute('open', '');
  const close = document.createElement('button');
  close.append('Close');
  dialog.append(close);
  document.body.replaceChildren(spacer, cell, dialog);
  window.scrollTo(0, 0);

  return {
    cell,
    close,
    link,
  };
};

describe('focusCell', () => {
  it('hands focus to the first link of the cell without scrolling to it', () => {
    const { cell, link } = page();

    focusCell(cell);

    assert.strictEqual(document.activeElement, link);
    assert.strictEqual(window.scrollY, 0);
  });

  it('leaves focus in a dialog, which gives it back itself once its close plays', () => {
    const { cell, close } = page();
    close.focus();

    focusCell(cell);

    assert.strictEqual(document.activeElement, close);
  });

  it('leaves focus as it is when the cell holds nothing to focus', () => {
    page();
    const empty = document.createElement('div');
    document.body.append(empty);

    focusCell(empty);

    assert.strictEqual(document.activeElement, document.body);
  });
});
