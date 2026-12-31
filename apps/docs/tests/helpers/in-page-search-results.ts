// The functions in this module run inside the browser page, which is sent only the source text of each: it references
// no import, constant or other function of the module and defines its helpers in its own body. The override for the
// `in-page-*.ts` modules in `vite.config.ts` says what else that changes.

/**
 * How far, in CSS pixels, the box round the search's results scrolls when the last result is brought into view while
 * the box is still growing to their height, held here at a part of it; none where the page shows no results.
 */
export const measureResultsDrift = (): null | number => {
  const box = document.querySelector<HTMLElement>(':has(> [role=listbox])');

  if (box === null) {
    return null;
  }

  box.style.setProperty('transition', 'none');
  box.style.setProperty('height', '100px');
  box.querySelector('[role=option]:last-child')?.scrollIntoView({
    block: 'nearest',
  });

  return box.scrollTop;
};
