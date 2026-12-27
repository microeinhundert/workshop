/**
 * Puts a stylesheet into the page and gives back what takes it out again.
 */
export const mountedStyles = (styles: string): (() => void) => {
  const element = document.createElement('style');

  element.append(styles);
  document.head.append(element);

  return () => {
    element.remove();
  };
};
