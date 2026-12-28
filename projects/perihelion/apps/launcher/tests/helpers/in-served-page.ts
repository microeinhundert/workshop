/**
 * Writes everything the policy of a page refuses to its console, from before the page has anything in it. It runs in
 * the page.
 */
export const tellRefusals = (mark: string) => {
  document.addEventListener('securitypolicyviolation', ({ blockedURI, effectiveDirective, target }) => {
    const place = target instanceof Element ? target.outerHTML.slice(0, 200) : 'the page';

    console.error(`${mark}${effectiveDirective} refused ${blockedURI} at ${place}`);
  });
};

/**
 * Writes a style into the page, which its policy refuses. It runs in the page.
 */
export const writeStyle = () => {
  const style = document.createElement('style');

  style.textContent = 'body { color: red }';
  document.head.append(style);
};

/**
 * Moves a timeline to these moments, one step right after the other, as a screen reader does, which presses no key. It
 * runs in the page.
 */
export const stepInPage = (timeline: HTMLElement | SVGElement, moments: readonly number[]) => {
  for (const moment of moments) {
    // React hears of a value only where the element's own setter wrote it.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(timeline, `${moment}`);
    timeline.dispatchEvent(
      new Event('input', {
        bubbles: true,
      }),
    );
  }
};

/**
 * The moment a timeline stands at. It runs in the page.
 */
export const momentInPage = (timeline: HTMLElement | SVGElement): number => {
  if (!(timeline instanceof HTMLInputElement)) {
    return Number.NaN;
  }

  return timeline.valueAsNumber;
};

/**
 * What the clock of the page says. It runs in the page.
 */
export const nowInPage = (): number => {
  return Date.now();
};
