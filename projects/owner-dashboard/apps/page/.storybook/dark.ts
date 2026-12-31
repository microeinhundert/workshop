/**
 * The dark theme, set where the frame of the page sets the one its reader chose.
 */
export const DARK = {
  beforeEach: () => {
    document.documentElement.dataset.theme = 'dark';

    return () => {
      delete document.documentElement.dataset.theme;
    };
  },
};
