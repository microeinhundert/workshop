/**
 * The parts of a click that tell a plain click from one the browser handles itself.
 */
type Click = Pick<MouseEvent, 'altKey' | 'button' | 'ctrlKey' | 'metaKey' | 'shiftKey'>;

/**
 * Whether a click is a plain press of the main button. A click with a modifier key or another button opens a link in
 * a new tab or window, or downloads it, so a component that takes over a link's click leaves those to the browser.
 */
export const isPlainClick = (click: Click) => {
  return click.button === 0 && !click.altKey && !click.ctrlKey && !click.metaKey && !click.shiftKey;
};
