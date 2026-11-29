// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';

import { focusCell } from '#src/shared/ui/virtual-grid/focus-cell.ts';

/**
 * A cell holding a link, attached to the document beside a dialog with a button, for each test to focus from.
 */
const page = () => {
  const cell = document.createElement('div');
  const link = document.createElement('a');
  link.setAttribute('href', '/image');
  link.append('Open');
  cell.append(document.createElement('span'), link);
  const dialog = document.createElement('dialog');
  const close = document.createElement('button');
  close.append('Close');
  dialog.append(close);
  document.body.replaceChildren(cell, dialog);

  return {
    cell,
    close,
    link,
  };
};

describe('focusCell', () => {
  it('hands focus to the first link of the cell', () => {
    const { cell, link } = page();

    focusCell(cell);

    assert.strictEqual(document.activeElement, link);
  });

  it('leaves focus in a dialog, which gives it back itself once its close plays', () => {
    const { cell, close } = page();
    close.focus();

    focusCell(cell);

    assert.strictEqual(document.activeElement, close);
  });

  it('leaves focus as it is when the cell holds nothing to focus', () => {
    const { close } = page();
    const empty = document.createElement('div');
    document.body.append(empty);

    focusCell(empty);

    assert.strictEqual(document.activeElement, document.body);
    assert.notStrictEqual(document.activeElement, close);
  });
});
