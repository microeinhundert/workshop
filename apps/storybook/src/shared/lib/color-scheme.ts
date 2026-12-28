/**
 * The two schemes of a page's colours.
 */
export type ColorScheme = 'dark' | 'light';

/**
 * Asks whether the reader's system is dark. Both halves of a Storybook ask it, its frame and its pages, so they are
 * never in different schemes.
 */
const darkSystem = matchMedia('(prefers-color-scheme: dark)');

/**
 * The scheme the reader's system has.
 */
export const systemScheme = (): ColorScheme => {
  if (darkSystem.matches) {
    return 'dark';
  }

  return 'light';
};

/**
 * Tells of every change of the reader's system until what it gives back is called.
 */
export const followScheme = (onChange: () => void): (() => void) => {
  darkSystem.addEventListener('change', onChange);

  return () => {
    darkSystem.removeEventListener('change', onChange);
  };
};
