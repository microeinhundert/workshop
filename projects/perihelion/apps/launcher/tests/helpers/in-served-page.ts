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
