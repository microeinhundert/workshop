/**
 * Presses Enter in a field, and again as soon as the page has taken that, which is before the Launcher has answered. It
 * runs in the page.
 */
export const enterTwiceInPage = (field: Element) => {
  /**
   * Presses Enter once.
   */
  const press = () => {
    field.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        key: 'Enter',
      }),
    );
  };

  // A message comes as the next task, once React has rendered what the first press changed.
  const { port1, port2 } = new MessageChannel();

  port1.addEventListener('message', press, {
    once: true,
  });
  port1.start();
  press();
  port2.postMessage('');
};
